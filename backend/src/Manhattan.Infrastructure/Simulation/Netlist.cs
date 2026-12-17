using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>
/// Circuits in the words of ngspice, and the answers in ours. The first one is written out, and of the others what is
/// different from the one before. ngspice runs commands that are in its input, so nothing that
/// somebody typed is in there: nets and parts have names of our own, and the rest is numbers.
/// </summary>
internal sealed partial class Netlist
{
    /// <summary>A net that is in no circuit. Its voltage in an answer is the number of the circuit that it is for.</summary>
    private const string Mark = "mark";

    private readonly IReadOnlyList<Circuit> _circuits;
    private readonly Circuit _circuit;
    private readonly Dictionary<string, string> _nodes;

    public string Text { get; }

    public Netlist(IReadOnlyList<Circuit> circuits, Tolerances tolerances)
    {
        _circuits = circuits;
        _circuit = circuits[0];
        _nodes = _circuit.Nets.Index().ToDictionary(net => net.Item, net => $"n{net.Index + 1}");
        _nodes[Circuit.Ground] = "0";
        Text = Write(tolerances);
    }

    private string Write(Tolerances tolerances)
    {
        var text = new StringBuilder("Manhattan\n"); // the first line is a title, whatever is on it
        void Line(FormattableString line) => text.Append(line.ToString(CultureInfo.InvariantCulture)).Append('\n');

        var models = _circuit.Elements
            .Select(element => element switch { Diode diode => diode.Model, Transistor transistor => transistor.Model, _ => null })
            .OfType<SpiceModel>().Distinct().Index()
            .ToDictionary(model => model.Item, model => $"m{model.Index + 1}");
        foreach (var (model, name) in models)
        {
            var type = model.Kind switch { ModelKind.Npn => "NPN", ModelKind.Pnp => "PNP", _ => "D" };
            Line($"""
                .model {name} {type}({string.Join(' ', model.Parameters.Select(parameter =>
                    string.Create(CultureInfo.InvariantCulture, $"{parameter.Key}={parameter.Value:R}")))})
                """);
        }

        foreach (var (k, source) in _circuit.Sources.Index())
        {
            Line($"v{k} {_nodes[source.Net]} 0 DC {source.Volts:R}");
        }

        Line($"v{Mark} {Mark} 0 DC 0");
        var saved = new List<string> { "all" };
        foreach (var (k, element) in _circuit.Elements.Index())
        {
            switch (element)
            {
                case Resistor resistor:
                    Line($"r{k} {_nodes[resistor.From.Net]} {_nodes[resistor.To.Net]} {resistor.Ohms:R}");
                    break;
                case Capacitor capacitor:
                    Line($"c{k} {_nodes[capacitor.From.Net]} {_nodes[capacitor.To.Net]} {capacitor.Farads:R}");
                    break;
                case Inductor inductor:
                    Line($"l{k} {_nodes[inductor.From.Net]} {_nodes[inductor.To.Net]} {inductor.Henries:R}");
                    break;
                case CurrentSource source:
                    Line($"i{k} {_nodes[source.From.Net]} {_nodes[source.To.Net]} DC {source.Amps:R}");
                    break;
                case Diode diode:
                    Line($"d{k} {_nodes[diode.Anode.Net]} {_nodes[diode.Cathode.Net]} {models[diode.Model]}");
                    saved.Add($"@d{k}[id]");
                    break;
                case Transistor transistor:
                    Line($"q{k} {_nodes[transistor.Collector.Net]} {_nodes[transistor.Base.Net]} {_nodes[transistor.Emitter.Net]} {models[transistor.Model]}");
                    saved.AddRange([$"@q{k}[ic]", $"@q{k}[ib]", $"@q{k}[ie]"]);
                    break;
                default:
                    throw new ArgumentOutOfRangeException(nameof(tolerances), $"It is not known how to write {element.Name} for ngspice.");
            }
        }

        Line($".options reltol={tolerances.Relative:R} vntol={tolerances.Volts:R} abstol={tolerances.Amps:R} temp={_circuit.Temperature:R}");
        Line($".save {string.Join(' ', saved)}");

        // Written as a file, the answer has all its digits.
        Line($".control\nset filetype=ascii\nset appendwrite");
        foreach (var (k, circuit) in _circuits.Index())
        {
            if (k > 0)
            {
                WriteChanges(_circuits[k - 1], circuit, Line);
            }

            // Without the answer before it, so that this can never be written twice when there is no new one.
            Line($"alter v{Mark} = {k}\nop\nwrite /dev/stdout\ndestroy all");
        }

        Line($"quit\n.endc\n.end");
        return text.ToString();
    }

    private static void WriteChanges(Circuit before, Circuit after, Action<FormattableString> line)
    {
        if (before.Elements.Count != after.Elements.Count || before.Sources.Length != after.Sources.Length)
        {
            throw NotAlike();
        }

        if (before.Temperature != after.Temperature)
        {
            line($"option temp={after.Temperature:R}");
        }

        foreach (var (k, (old, source)) in before.Sources.Zip(after.Sources).Index())
        {
            if (old with { Volts = source.Volts } != source)
            {
                throw NotAlike();
            }

            if (old != source)
            {
                line($"alter v{k} = {source.Volts:R}");
            }
        }

        foreach (var (k, (old, element)) in before.Elements.Zip(after.Elements).Index())
        {
            switch (old, element)
            {
                case var _ when old == element:
                    break;
                case (Resistor a, Resistor b) when a with { Ohms = b.Ohms } == b:
                    line($"alter r{k} = {b.Ohms:R}");
                    break;
                case (Capacitor a, Capacitor b) when a with { Farads = b.Farads } == b:
                    line($"alter c{k} = {b.Farads:R}");
                    break;
                case (CurrentSource a, CurrentSource b) when a with { Amps = b.Amps } == b:
                    line($"alter i{k} = {b.Amps:R}");
                    break;
                default:
                    throw NotAlike();
            }
        }
    }

    private static ArgumentException NotAlike() => new("Circuits that are solved together differ only in temperature and values.");

    /// <returns>For each circuit, or null where there is no complete answer, whatever else the output says.</returns>
    public Solution?[] ReadSolutions(string output)
    {
        var simulator = VersionPattern().Match(output) is { Success: true } version ? version.Value : "ngspice";
        var solutions = new Solution?[_circuits.Count];
        foreach (Match answer in AnswerPattern().Matches(output))
        {
            if (ReadValues(answer) is { } values
                && (values.TryGetValue($"v({Mark})", out var mark) || values.TryGetValue(Mark, out mark))
                && mark >= 0 && mark < solutions.Length)
            {
                solutions[(int)Math.Round(mark)] = ReadSolution(values, simulator);
            }
        }

        return solutions;
    }

    /// <returns>Null when something is missing in it.</returns>
    private Solution? ReadSolution(Dictionary<string, double> values, string simulator)
    {
        var isComplete = true;
        double Value(params string[] names)
        {
            foreach (var name in names)
            {
                if (values.TryGetValue(name, out var value) && double.IsFinite(value))
                {
                    return value;
                }
            }

            isComplete = false;
            return 0;
        }

        var elements = _circuit.Elements.Index().ToList();
        var solution = new Solution(
            simulator,
            _nodes.ToDictionary(node => node.Key, node => node.Value == "0" ? 0 : Value($"v({node.Value})", node.Value)),

            // ngspice counts the current into a source.
            _circuit.Sources.Index().ToDictionary(source => source.Item.Net, source => -Value($"i(v{source.Index})", $"v{source.Index}#branch")),
            elements.Where(element => element.Item is Diode).ToDictionary(
                element => element.Item.Name, element => Current("d", element.Index, "id")),
            elements.Where(element => element.Item is Transistor).ToDictionary(
                element => element.Item.Name,
                element => new TransistorAmps(
                    Current("q", element.Index, "ic"), Current("q", element.Index, "ib"), Current("q", element.Index, "ie"))),
            elements.Where(element => element.Item is Inductor).ToDictionary(
                element => element.Item.Name, element => Value($"i(l{element.Index})", $"l{element.Index}#branch")));
        return isComplete ? solution : null;

        double Current(string kind, int k, string terminal) => Value($"i(@{kind}{k}[{terminal}])", $"@{kind}{k}[{terminal}]");
    }

    /// <summary>
    /// The names are listed as "0 v(n1) voltage", and then come their values in the same order, after the number of the point.
    /// </summary>
    private static Dictionary<string, double>? ReadValues(Match answer)
    {
        var names = answer.Groups["names"].Value.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(line => line.Split('\t', ' ')[1]).ToList();
        var numbers = answer.Groups["values"].Value.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Skip(1).Take(names.Count)
            .Select(text => double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ? number : double.NaN)
            .ToList();
        return numbers.Count == names.Count
            ? names.Zip(numbers).ToDictionary(value => value.First, value => value.Second)
            : null;
    }

    [GeneratedRegex(@"^Plotname: Operating Point\r?\n.*?^Variables:\r?\n(?<names>.*?)^Values:\r?\n(?<values>.*?)(?=Title: |\z)", RegexOptions.Multiline | RegexOptions.Singleline)]
    private static partial Regex AnswerPattern();

    [GeneratedRegex(@"ngspice-[\w.]+")]
    private static partial Regex VersionPattern();
}
