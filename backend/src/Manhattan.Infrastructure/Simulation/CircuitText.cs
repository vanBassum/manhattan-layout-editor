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
        _nodes[circuit.Reference] = "0";
    }

    public void Line(FormattableString line) => _text.Append(line.ToString(CultureInfo.InvariantCulture)).Append('\n');

    /// <param name="excitation">The small signal. With one, all currents of transistors and diodes run through a meter: ngspice gives the direct current for them at any frequency.</param>
    public void AddElements(Excitation? excitation = null) => AddElements(
        excitation is not null,
        source => $"DC {Text(source.Volts)}{SignalOf(excitation, ExcitationKind.Voltage, source.Net)}",
        source => $"DC {Text(source.Amps)}{SignalOf(excitation, ExcitationKind.Current, source.Name)}");

    /// <summary>
    /// With what the sources do over the time. One with a signal is two: the first goes from the direct value to the first
    /// level of the signal, and the second does what the signal does from there.
    /// </summary>
    /// <param name="stop">How long it takes, in s.</param>
    public void AddElements(DrivenCircuit driven, double stop)
    {
        AddElements(
            hasMeters: true,
            source => driven.SignalOf(source) is { } signal ? FirstOf(signal, source.Volts, driven.Start, stop) : $"DC {Text(source.Volts)}",
            source => driven.SignalOf(source) is { } signal ? FirstOf(signal, source.Amps, driven.Start, stop) : $"DC {Text(source.Amps)}",
            source => driven.SignalOf(source) is not null);
        foreach (var (k, source) in _circuit.Sources.Index())
        {
            if (driven.SignalOf(source) is { } signal)
            {
                Line($"vw{k} w{k} 0 DC 0 {WordOf(signal)}({string.Join(' ', WaveOf(signal, stop))})");
            }
        }

        foreach (var (k, element) in _circuit.Elements.Index())
        {
            if (element is CurrentSource source && driven.SignalOf(source) is { } signal)
            {
                Line($"iw{k} {_nodes[source.From.Net]} {_nodes[source.To.Net]} DC 0 {WordOf(signal)}({string.Join(' ', WaveOf(signal, stop))})");
            }
        }
    }

    /// <param name="hasMeters">Whether all currents of transistors and diodes run through a meter. What ngspice says of them by itself is only right at rest.</param>
    /// <param name="isSplit">Whether a source is on top of another one, on the node w with its number.</param>
    private void AddElements(
        bool hasMeters, Func<VoltageSource, string> volts, Func<CurrentSource, string> amps, Func<VoltageSource, bool>? isSplit = null)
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
            Line($"v{k} {_nodes[source.Net]} {(isSplit?.Invoke(source) == true ? $"w{k}" : "0")} {volts(source)}");
        }

        // A current source drives its current into the second node.
        foreach (var (k, supply) in _circuit.Supplies.Index())
        {
            if (supply.Kind == SupplyKind.Voltage)
            {
                Line($"vs{k} {_nodes[supply.Positive]} {_nodes[supply.Negative]} DC {Text(supply.Value)}");
            }
            else
            {
                Line($"is{k} {_nodes[supply.Negative]} {_nodes[supply.Positive]} DC {Text(supply.Value)}");
            }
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
                    Line($"i{k} {_nodes[source.From.Net]} {_nodes[source.To.Net]} {amps(source)}");
                    break;
                case Diode diode:
                    Line($"d{k} {Into(diode.Anode, $"vd{k}")} {_nodes[diode.Cathode.Net]} {models[diode.Model]}");
                    break;
                case Transistor transistor:
                    Line($"q{k} {Into(transistor.Collector, $"vc{k}")} {Into(transistor.Base, $"vb{k}")} {Into(transistor.Emitter, $"ve{k}")} {models[transistor.Model]}");
                    break;
                default:
                    throw new InvalidOperationException($"It is not known how to write {element.Name} for ngspice.");
            }
        }

        // The node to connect to: the net itself, or what is behind a meter in it.
        string Into(Terminal terminal, string meter)
        {
            if (!hasMeters)
            {
                return _nodes[terminal.Net];
            }

            Line($"{meter} {_nodes[terminal.Net]} x{meter} DC 0");
            return $"x{meter}";
        }
    }

    /// <summary>From the direct value to the first level, in the time of an edge. It stays there: the pulse takes longer than the measurement.</summary>
    private static string FirstOf(Signal signal, double rest, StartPoint start, double stop) =>
        $"DC {Text(signal.ValueAt(0, rest, start))} PULSE({string.Join(' ', RampOf(signal, rest, start, stop))})";

    private static IEnumerable<string> RampOf(Signal signal, double rest, StartPoint start, double stop)
    {
        var (first, edge) = (signal.Waveform!.First, signal.Waveform.StartEdge);
        return new[] { signal.ValueAt(0, rest, start), first, 0, edge, edge, Forever(stop), 2 * Forever(stop) }.Select(Text);
    }

    private static string WordOf(Signal signal) => signal.Waveform is SineWave ? "SIN" : "PULSE";

    /// <summary>The signal, less its first level.</summary>
    private static IEnumerable<string> WaveOf(Signal signal, double stop)
    {
        double[] numbers = signal.Waveform switch
        {
            SineWave sine => [sine.Offset - sine.First, sine.Amplitude, sine.Hertz, sine.Delay, 0, sine.Phase],
            EdgedWave { Shape: var shape } =>
            [
                0, shape.To - shape.From, shape.Delay, shape.Rise, shape.Fall,
                double.IsFinite(shape.Width) ? shape.Width : Forever(stop),
                double.IsFinite(shape.Period) ? shape.Period : 2 * Forever(stop),
            ],
            _ => throw new InvalidOperationException($"It is not known how to write the signal on {signal.Subject} for ngspice."),
        };
        return numbers.Select(Text);
    }

    private static double Forever(double stop) => 10 * stop;

    private static string Text(double value) => value.ToString("R", CultureInfo.InvariantCulture);

    private static string SignalOf(Excitation? excitation, ExcitationKind kind, string subject) =>
        excitation is not null && (excitation.Kind, excitation.Subject) == (kind, subject)
            ? string.Create(CultureInfo.InvariantCulture, $" AC {excitation.Amplitude:R} {excitation.Phase:R}")
            : "";

    public static string Options(Tolerances tolerances, Circuit circuit) => string.Create(
        CultureInfo.InvariantCulture,
        $"reltol={tolerances.Relative:R} vntol={tolerances.Volts:R} abstol={tolerances.Amps:R} temp={circuit.Temperature:R}");

    /// <summary>Written as a file, an answer has all its digits.</summary>
    public void StartCommands(bool isBinary = false) => Line($".control\nset filetype={(isBinary ? "binary" : "ascii")}\nset appendwrite");

    public string End()
    {
        Line($"quit\n.endc\n.end");
        return _text.ToString();
    }

    /// <summary>Makes of one circuit the next.</summary>
    public void AddChanges(Circuit before, Circuit after)
    {
        if (before.Elements.Count != after.Elements.Count || before.Sources.Length != after.Sources.Length
            || !before.Supplies.SequenceEqual(after.Supplies))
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
                case (Inductor a, Inductor b) when a with { Henries = b.Henries } == b:
                    Line($"alter l{k} = {b.Henries:R}");
                    break;
                case (CurrentSource a, CurrentSource b) when a with { Amps = b.Amps } == b:
                    Line($"alter i{k} = {b.Amps:R}");
                    break;
                default:
                    throw NotAlike();
            }
        }
    }

    /// <summary>Gives the sources the signals of the next circuit, after <see cref="AddChanges"/>.</summary>
    public void AddChangedSignals(DrivenCircuit before, DrivenCircuit after, double stop)
    {
        foreach (var (k, (old, source)) in before.Circuit.Sources.Zip(after.Circuit.Sources).Index())
        {
            AddChange($"v{k}", before.SignalOf(old), after.SignalOf(source), old.Volts, source.Volts);
        }

        foreach (var (k, (old, element)) in before.Circuit.Elements.Zip(after.Circuit.Elements).Index())
        {
            if ((old, element) is (CurrentSource was, CurrentSource source))
            {
                AddChange($"i{k}", before.SignalOf(was), after.SignalOf(source), was.Amps, source.Amps);
            }
        }

        void AddChange(string name, Signal? old, Signal? signal, double oldRest, double rest)
        {
            if ((old, oldRest) == (signal, rest) || signal is null)
            {
                return;
            }

            if (old is null || WordOf(old) != WordOf(signal))
            {
                throw NotAlike();
            }

            Line($"alter @{name}[pulse] = [ {string.Join(' ', RampOf(signal, rest, after.Start, stop))} ]");
            Line($"alter @{name.Insert(1, "w")}[{(signal.Waveform is SineWave ? "sin" : "pulse")}] = [ {string.Join(' ', WaveOf(signal, stop))} ]");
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
        _circuit.Supplies.Index().ToDictionary(
            supply => supply.Item.Name,
            supply => supply.Item.Kind == SupplyKind.Voltage
                ? -values.Real($"i(vs{supply.Index})", $"vs{supply.Index}#branch")
                : supply.Item.Value),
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
    /// <param name="isAsked">Which names. Left out: all of them.</param>
    public IReadOnlyDictionary<string, TValue> ByName<TElement, TValue>(Func<int, TValue> valueOf, Func<string, bool>? isAsked = null)
        where TElement : CircuitElement =>
        _circuit.Elements.Index().Where(element => element.Item is TElement && isAsked?.Invoke(element.Item.Name) != false)
            .ToDictionary(element => element.Item.Name, element => valueOf(element.Index));

    public string NodeOf(string net) => _nodes[net];

    /// <summary>What somebody knows a node by, such as "the base of Q1". Null for what is not in their circuit.</summary>
    public string? PlaceOfNode(string node)
    {
        if (_nodes.FirstOrDefault(net => net.Value == node).Key is { } name)
        {
            return $"the net {name}";
        }

        // Behind a meter, or inside the part.
        var match = InsidePattern().Match(node);
        return match.Success && int.Parse(match.Groups["number"].Value, CultureInfo.InvariantCulture) is var k && k < _circuit.Elements.Count
            ? match.Groups["terminal"].Value switch
            {
                "c" or "collector" => $"the collector of {_circuit.Elements[k].Name}",
                "b" or "base" => $"the base of {_circuit.Elements[k].Name}",
                "e" or "emitter" => $"the emitter of {_circuit.Elements[k].Name}",
                _ => _circuit.Elements[k].Name,
            }
            : null;
    }

    /// <inheritdoc cref="PlaceOfNode"/>
    public string? PlaceOfPart(string name) =>
        int.TryParse(name.AsSpan(1), CultureInfo.InvariantCulture, out var k) && k >= 0 && k < _circuit.Elements.Count ? _circuit.Elements[k].Name : null;

    [GeneratedRegex(@"^(?:xv(?<terminal>[cbed])(?<number>\d+)|[qd](?<number>\d+)#(?<terminal>\w+))$")]
    private static partial Regex InsidePattern();

    /// <summary>The names of everything that is not inside a part.</summary>
    public IEnumerable<string> Nodes => _nodes.Values.Where(node => node != "0").Append(Mark);

    public static string SimulatorIn(string output) => VersionPattern().Match(output) is { Success: true } version ? version.Value : "ngspice";

    [GeneratedRegex(@"ngspice-[\w.]+")]
    private static partial Regex VersionPattern();
}
