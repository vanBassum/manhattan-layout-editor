using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>
/// A circuit in the words of ngspice, and the answer in ours. ngspice runs commands that are in its input, so nothing that
/// somebody typed is in there: nets and parts have names of our own, and the rest is numbers.
/// </summary>
internal sealed partial class Netlist
{
    private readonly Circuit _circuit;
    private readonly Dictionary<string, string> _nodes;

    public string Text { get; }

    public Netlist(Circuit circuit, Tolerances tolerances)
    {
        _circuit = circuit;
        _nodes = circuit.Nets.Index().ToDictionary(net => net.Item, net => $"n{net.Index + 1}");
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
            }
        }

        Line($".options reltol={tolerances.Relative:R} vntol={tolerances.Volts:R} abstol={tolerances.Amps:R} temp={_circuit.Temperature:R}");
        Line($".save {string.Join(' ', saved)}");

        // Written as a file, the answer has all its digits.
        text.Append(".control\nset filetype=ascii\nop\nwrite /dev/stdout\nquit\n.endc\n.end\n");
        return text.ToString();
    }

    /// <returns>Null when there is no complete answer in it, whatever else it says.</returns>
    public Solution? ReadSolution(string output)
    {
        if (ReadValues(output) is not { } values)
        {
            return null;
        }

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
            VersionPattern().Match(output) is { Success: true } version ? version.Value : "ngspice",
            _nodes.ToDictionary(node => node.Key, node => node.Value == "0" ? 0 : Value($"v({node.Value})", node.Value)),

            // ngspice counts the current into a source.
            _circuit.Sources.Index().ToDictionary(source => source.Item.Net, source => -Value($"i(v{source.Index})", $"v{source.Index}#branch")),
            elements.Where(element => element.Item is Diode).ToDictionary(
                element => element.Item.Name, element => Current("d", element.Index, "id")),
            elements.Where(element => element.Item is Transistor).ToDictionary(
                element => element.Item.Name,
                element => new TransistorAmps(
                    Current("q", element.Index, "ic"), Current("q", element.Index, "ib"), Current("q", element.Index, "ie"))));
        return isComplete ? solution : null;

        double Current(string kind, int k, string terminal) => Value($"i(@{kind}{k}[{terminal}])", $"@{kind}{k}[{terminal}]");
    }

    /// <summary>
    /// The names are listed as "0 v(n1) voltage", and then come their values in the same order, after the number of the point.
    /// </summary>
    private static Dictionary<string, double>? ReadValues(string output)
    {
        var parts = AnswerPattern().Match(output);
        if (!parts.Success)
        {
            return null;
        }

        var names = parts.Groups["names"].Value.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(line => line.Split('\t', ' ')[1]).ToList();
        var numbers = parts.Groups["values"].Value.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Skip(1).Take(names.Count)
            .Select(text => double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ? number : double.NaN)
            .ToList();
        return numbers.Count == names.Count
            ? names.Zip(numbers).ToDictionary(value => value.First, value => value.Second)
            : null;
    }

    [GeneratedRegex(@"^Plotname: Operating Point\r?\n.*?^Variables:\r?\n(?<names>.*?)^Values:\r?\n(?<values>.*)", RegexOptions.Multiline | RegexOptions.Singleline)]
    private static partial Regex AnswerPattern();

    [GeneratedRegex(@"ngspice-[\w.]+")]
    private static partial Regex VersionPattern();
}
