using System.Globalization;
using System.Numerics;
using System.Text;
using System.Text.RegularExpressions;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>
/// A circuit in the words of ngspice, for every analysis. It is written out once; of the circuits that are solved with it
/// only what is different follows. ngspice runs commands that are in its input, so nothing that somebody typed is in
/// there: nets and parts have names of our own, and the rest is numbers.
/// </summary>
internal sealed partial class CircuitText
{
    /// <summary>A net that is in no circuit. Its voltage in an answer is the number of the circuit that it is for.</summary>
    public const string Mark = "mark";

    private readonly Circuit _circuit;
    private readonly Dictionary<string, string> _nodes;
    private readonly StringBuilder _text = new("Manhattan\n"); // the first line is a title, whatever is on it

    public CircuitText(Circuit circuit)
    {
        _circuit = circuit;
        _nodes = circuit.Nets.Index().ToDictionary(net => net.Item, net => $"n{net.Index + 1}");
        _nodes[Circuit.Ground] = "0";
    }

    public void Line(FormattableString line) => _text.Append(line.ToString(CultureInfo.InvariantCulture)).Append('\n');

    /// <param name="excitation">The small signal. With one, all currents of transistors and diodes run through a meter: ngspice gives the direct current for them at any frequency.</param>
    public void AddElements(Excitation? excitation = null)
    {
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
            Line($"v{k} {_nodes[source.Net]} 0 DC {source.Volts:R}{SignalOf(excitation, ExcitationKind.Voltage, source.Net)}");
        }

        Line($"v{Mark} {Mark} 0 DC 0 AC 0");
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
                    Line($"i{k} {_nodes[source.From.Net]} {_nodes[source.To.Net]} DC {source.Amps:R}{SignalOf(excitation, ExcitationKind.Current, source.Name)}");
                    break;
                case Diode diode:
                    Line($"d{k} {Into(diode.Anode, $"vd{k}")} {_nodes[diode.Cathode.Net]} {models[diode.Model]}");
                    break;
                case Transistor transistor:
                    Line($"q{k} {Into(transistor.Collector, $"vc{k}")} {Into(transistor.Base, $"vb{k}")} {Into(transistor.Emitter, $"ve{k}")} {models[transistor.Model]}");
                    break;
                default:
                    throw new ArgumentOutOfRangeException(nameof(excitation), $"It is not known how to write {element.Name} for ngspice.");
            }
        }

        // The node to connect to: the net itself, or what is behind a meter in it.
        string Into(Terminal terminal, string meter)
        {
            if (excitation is null)
            {
                return _nodes[terminal.Net];
            }

            Line($"{meter} {_nodes[terminal.Net]} x{meter} DC 0");
            return $"x{meter}";
        }
    }

    private static string SignalOf(Excitation? excitation, ExcitationKind kind, string subject) =>
        excitation is not null && (excitation.Kind, excitation.Subject) == (kind, subject)
            ? string.Create(CultureInfo.InvariantCulture, $" AC {excitation.Amplitude:R} {excitation.Phase:R}")
            : "";

    public static string Options(Tolerances tolerances, Circuit circuit) => string.Create(
        CultureInfo.InvariantCulture,
        $"reltol={tolerances.Relative:R} vntol={tolerances.Volts:R} abstol={tolerances.Amps:R} temp={circuit.Temperature:R}");

    /// <summary>Written as a file, an answer has all its digits.</summary>
    public void StartCommands() => Line($".control\nset filetype=ascii\nset appendwrite");

    public string End()
    {
        Line($"quit\n.endc\n.end");
        return _text.ToString();
    }

    /// <summary>Makes of one circuit the next.</summary>
    public void AddChanges(Circuit before, Circuit after)
    {
        if (before.Elements.Count != after.Elements.Count || before.Sources.Length != after.Sources.Length)
        {
            throw NotAlike();
        }

        if (before.Temperature != after.Temperature)
        {
            Line($"option temp={after.Temperature:R}");
        }

        foreach (var (k, (old, source)) in before.Sources.Zip(after.Sources).Index())
        {
            if (old with { Volts = source.Volts } != source)
            {
                throw NotAlike();
            }

            if (old != source)
            {
                Line($"alter v{k} = {source.Volts:R}");
            }
        }

        foreach (var (k, (old, element)) in before.Elements.Zip(after.Elements).Index())
        {
            switch (old, element)
            {
                case var _ when old == element:
                    break;
                case (Resistor a, Resistor b) when a with { Ohms = b.Ohms } == b:
                    Line($"alter r{k} = {b.Ohms:R}");
                    break;
                case (Capacitor a, Capacitor b) when a with { Farads = b.Farads } == b:
                    Line($"alter c{k} = {b.Farads:R}");
                    break;
                case (CurrentSource a, CurrentSource b) when a with { Amps = b.Amps } == b:
                    Line($"alter i{k} = {b.Amps:R}");
                    break;
                default:
                    throw NotAlike();
            }
        }
    }

    private static ArgumentException NotAlike() => new("Circuits that are solved together differ only in temperature and values.");

    /// <summary>The circuit at rest, from the values of a plot.</summary>
    /// <param name="diodeAmps">What flows into the diode with this number.</param>
    public Solution SolutionOf(PlotValues values, string simulator, Func<int, double> diodeAmps, Func<int, TransistorAmps> transistorAmps) => new(
        simulator,
        _nodes.ToDictionary(node => node.Key, node => node.Value == "0" ? 0 : values.Real($"v({node.Value})", node.Value)),

        // ngspice counts the current into a source.
        _circuit.Sources.Index().ToDictionary(source => source.Item.Net, source => -values.Real($"i(v{source.Index})", $"v{source.Index}#branch")),
        ByName<Diode, double>(diodeAmps),
        ByName<Transistor, TransistorAmps>(transistorAmps),
        ByName<Inductor, double>(k => values.Real($"i(l{k})", $"l{k}#branch")));

    /// <summary>Every net with its voltages, by point.</summary>
    public IReadOnlyDictionary<string, Complex[]> WavesOfNets(PlotValues values, int points) =>
        _nodes.ToDictionary(node => node.Key, node => node.Value == "0" ? new Complex[points] : values.All($"v({node.Value})", node.Value));

    public IReadOnlyDictionary<string, Complex[]> WavesOfSources(PlotValues values) => _circuit.Sources.Index().ToDictionary(
        source => source.Item.Net,
        source => Array.ConvertAll(values.All($"i(v{source.Index})", $"v{source.Index}#branch"), Complex.Negate));

    /// <summary>For every element of a kind, by its name, what belongs to its number.</summary>
    public IReadOnlyDictionary<string, TValue> ByName<TElement, TValue>(Func<int, TValue> valueOf)
        where TElement : CircuitElement =>
        _circuit.Elements.Index().Where(element => element.Item is TElement).ToDictionary(element => element.Item.Name, element => valueOf(element.Index));

    /// <summary>The names of everything that is not inside a part.</summary>
    public IEnumerable<string> Nodes => _nodes.Values.Where(node => node != "0").Append(Mark);

    public static string SimulatorIn(string output) => VersionPattern().Match(output) is { Success: true } version ? version.Value : "ngspice";

    [GeneratedRegex(@"ngspice-[\w.]+")]
    private static partial Regex VersionPattern();
}
