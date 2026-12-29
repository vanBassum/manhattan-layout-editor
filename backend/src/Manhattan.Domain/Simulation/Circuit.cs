using System.Collections.Immutable;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// The schematic as an electrical circuit, on its bench. It can be simulated when nothing is missing; it says what is.
/// </summary>
/// <remarks>All nets with a name for ground are the same net here.</remarks>
public sealed class Circuit
{
    public const string Ground = "GND";

    /// <summary>A wiper keeps some resistance at the ends, and a simulator cannot solve a resistor of 0 Ω.</summary>
    private const double WiperOhms = 1e-3;

    private readonly Bench _bench;
    private readonly Netlist _netlist;
    private readonly List<CircuitElement> _elements = [];
    private readonly List<CircuitGap> _gaps = [];

    /// <summary>The nets that a direct current can flow between.</summary>
    private readonly UnionFind<string> _conducting = new();

    /// <summary>All nets but ground. A pin that is left open on purpose has a net of its own.</summary>
    public ImmutableSortedSet<string> Nets { get; }

    public IReadOnlyList<CircuitElement> Elements => _elements;

    public ImmutableArray<VoltageSource> Sources { get; }

    /// <summary>The supplies on the bench, with the nets of the circuit that their ends are on.</summary>
    public ImmutableArray<Supply> Supplies { get; }

    /// <summary>The meters on the bench, with the nets of the circuit that their ends are on.</summary>
    public IEnumerable<Meter> Meters => _bench.Meters.Values
        .Select(meter => meter with { Positive = NetCalled(meter.Positive), Negative = NetCalled(meter.Negative) });

    /// <summary>
    /// The net that every voltage is measured from: ground, and without it the net that the first supply takes its
    /// current back on. A circuit needs no ground to be measured.
    /// </summary>
    public string Reference { get; } = Ground;

    /// <summary>In °C.</summary>
    public double Temperature => _bench.Temperature;

    public IReadOnlyList<CircuitGap> Gaps => _gaps;

    public Circuit(Design design)
    {
        _bench = design.Bench;
        var connectivity = design.Connect();
        _netlist = connectivity.Netlist;
        _gaps.AddRange(design.CheckSchematic()
            .Where(problem => problem is NetsShorted or PinUnconnected)
            .Select(problem => new CircuitGap(GapKind.Schematic, (problem as PinUnconnected)?.Pin.Part, problem.Message)));

        var parts = design.Parts.Values.Where(part => part.Definition.Behavior != Behavior.None).ToList();
        Nets = parts.SelectMany(part => part.Pins).Select(NetOf).Where(net => net != Ground)
            .ToImmutableSortedSet(NaturalOrder.Comparer);
        foreach (var part in parts)
        {
            Add(part);
        }

        Supplies = [.. SuppliesOf(design.Bench)];
        var hasGround = parts.SelectMany(part => part.Pins).Any(pin => NetOf(pin) == Ground);
        if (!hasGround && Supplies.OrderBy(supply => supply.Kind).FirstOrDefault() is { } first)
        {
            Reference = first.Negative;
            _conducting.Join(Reference, Ground);
        }

        if (parts.Count == 0)
        {
            _gaps.Add(new(GapKind.Schematic, null, "There are no parts to measure."));
        }
        else if (!hasGround && Supplies.IsEmpty)
        {
            _gaps.Add(new(
                GapKind.Schematic, null, "Nothing is connected to ground. Put a label GND on the net to measure from, or connect a supply."));
        }
        else if (Nets.IsEmpty)
        {
            _gaps.Add(new(GapKind.Schematic, null, "Everything is connected to ground, so there is nothing to measure."));
        }

        var sources = ImmutableArray.CreateBuilder<VoltageSource>();
        foreach (var (net, volts) in _bench.Sources)
        {
            if (Nets.Contains(net))
            {
                sources.Add(new(net, volts));
                _conducting.Join(net, Ground);
            }
            else if (connectivity.Shorts.All(names => !names.Contains(net)))
            {
                _gaps.Add(new(GapKind.Source, net, $"There is a source on {net}, but no part is on a net with that label."));
            }
        }

        Sources = sources.ToImmutable();
        AddFormulas();
        AddShortedInductors();

        // What a forgotten wire or an unknown part does to the rest is no news.
        if (_gaps.TrueForAll(gap => gap.Kind is not (GapKind.Schematic or GapKind.Behavior)))
        {
            AddFloatingNets([.. design.Wiring.Labels.Select(label => label.Name)]);
        }
    }

    private Circuit(Circuit other, IEnumerable<CircuitElement> elements, IEnumerable<VoltageSource> sources)
    {
        (_bench, _netlist, _gaps, _conducting, Nets) = (other._bench, other._netlist, other._gaps, other._conducting, other.Nets);
        (Supplies, Reference) = (other.Supplies, other.Reference);
        _elements = [.. elements];
        Sources = [.. sources];
    }

    /// <summary>The same circuit with other values for its sources.</summary>
    internal Circuit WithSources(Func<VoltageSource, double> volts, Func<CurrentSource, double> amps) => new(
        this,
        _elements.Select(element => element is CurrentSource source ? source with { Amps = amps(source) } : element),
        Sources.Select(source => source with { Volts = volts(source) }));

    /// <summary>The net of a pin; that of a pin on no net is called after the pin.</summary>
    private string NetOf(PinId pin) => _netlist.NetOf(pin) switch
    {
        null => pin.ToString(),
        { } net when NetLabel.IsGround(net) => Ground,
        { } net => net,
    };

    /// <summary>A setting with a formula has no number until the bench worked it out, and its old one says nothing.</summary>
    private void AddFormulas()
    {
        var formulas = _bench.Supplies.Values.Select(supply => (Instrument: supply.Name, supply.Formula))
            .Append((Instrument: "The temperature chamber", Formula: _bench.ChamberFormula))
            .Where(setting => setting.Formula.Length > 0);
        foreach (var (instrument, formula) in formulas)
        {
            _gaps.Add(new(
                GapKind.Value,
                instrument,
                $"{instrument} is set to the formula \"{formula}\", which only the bench in the viewer works out. Measure there, or give it a number."));
        }
    }

    /// <summary>The supplies whose ends are both on a net with a part. Of the others it says what is missing.</summary>
    private IEnumerable<Supply> SuppliesOf(Bench bench)
    {
        foreach (var supply in bench.Supplies.Values)
        {
            var (positive, negative) = (NetCalled(supply.Positive), NetCalled(supply.Negative));
            if (new[] { positive, negative }.FirstOrDefault(net => net != Ground && !Nets.Contains(net)) is { } loose)
            {
                _gaps.Add(new(GapKind.Source, supply.Name, $"{supply.Name} is connected to {loose}, but no part is on that net."));
                continue;
            }

            if (supply.Kind == SupplyKind.Voltage)
            {
                _conducting.Join(positive, negative);
            }

            yield return supply with { Positive = positive, Negative = negative };
        }
    }

    private static string NetCalled(string label) => NetLabel.IsGround(label) ? Ground : label;

    private Terminal TerminalOf(PinId pin) => new(pin, NetOf(pin));

    private void Add(Part part)
    {
        var (name, definition) = (part.Reference, part.Definition);
        var ends = definition.Pins.Select(pin => TerminalOf(new(name, pin.Number))).ToList();
        Terminal Called(string pin) => TerminalOf(new(name, definition.PinCalled(pin)));
        switch (definition.Behavior)
        {
            case Behavior.Resistor:
                _conducting.Join(ends[0].Net, ends[1].Net);
                AddWithValue(part, "Ω", "10k", ohms => new Resistor(name, ends[0], ends[1], ohms));
                break;
            case Behavior.Trimmer:
                AddTrimmer(part);
                break;
            case Behavior.Capacitor:
                AddWithValue(part, "F", "100nF", farads => new Capacitor(name, ends[0], ends[1], farads));
                break;
            case Behavior.Inductor:
                _conducting.Join(ends[0].Net, ends[1].Net);
                AddWithValue(part, "H", "10mH", henries => new Inductor(name, ends[0], ends[1], henries));
                break;
            case Behavior.CurrentSource:
                AddWithValue(part, "A", "1mA", amps => new CurrentSource(name, ends[0], ends[1], amps));
                break;
            case Behavior.Diode:
                _conducting.Join(ends[0].Net, ends[1].Net);
                AddWithModel(part, ModelKind.Diode, model => new Diode(name, Called("A"), Called("K"), model));
                break;
            case Behavior.Npn or Behavior.Pnp:
                _conducting.Join(ends[0].Net, ends[1].Net);
                _conducting.Join(ends[1].Net, ends[2].Net);
                AddWithModel(
                    part,
                    definition.Behavior == Behavior.Npn ? ModelKind.Npn : ModelKind.Pnp,
                    model => new Transistor(name, Called("C"), Called("B"), Called("E"), model));
                break;
            default:
                _gaps.Add(new(
                    GapKind.Behavior, name, $"{name} is a {definition.Name}, and it is not known what that does in a circuit."));
                break;
        }
    }

    private void AddWithValue(Part part, string unit, string example, Func<double, CircuitElement> element)
    {
        if (Quantity.Parse(part.Value, unit) is > 0 and var value)
        {
            _elements.Add(element(value));
            return;
        }

        _gaps.Add(new(GapKind.Value, part.Reference, part.Value.Length == 0
            ? $"{part.Reference} has no value. Give it one, such as {example}."
            : $"The value \"{part.Value}\" of {part.Reference} cannot be used. Write it as {example}."));
    }

    private void AddTrimmer(Part part)
    {
        var wiper = new PinId(part.Reference, part.Definition.PinCalled("W"));
        var ends = part.Pins.Where(pin => pin != wiper).ToList();
        foreach (var end in ends)
        {
            _conducting.Join(NetOf(end), NetOf(wiper));
        }

        // With a gap nothing is simulated, so it does not matter that the position is 0 then.
        if (!_bench.Trimmers.TryGetValue(part.Reference, out var percent))
        {
            _gaps.Add(new(GapKind.Trimmer, part.Reference, $"The position of {part.Reference} is not set."));
        }

        AddWithValue(part, "Ω", "10k", ohms =>
        {
            _elements.Add(new Resistor(
                $"{part.Reference}.{ends[0].Number}-{wiper.Number}", TerminalOf(ends[0]), TerminalOf(wiper), Math.Max(ohms * percent / 100, WiperOhms)));
            return new Resistor(
                $"{part.Reference}.{wiper.Number}-{ends[1].Number}", TerminalOf(wiper), TerminalOf(ends[1]), Math.Max(ohms * (100 - percent) / 100, WiperOhms));
        });
    }

    private void AddWithModel(Part part, ModelKind kind, Func<SpiceModel, CircuitElement> element)
    {
        var name = part.Reference;
        if (part.Value.Length == 0)
        {
            _gaps.Add(new(GapKind.Value, name, $"{name} has no value. Give it its type, such as BC546."));
        }
        else if (!_bench.Models.TryGetValue(part.Value, out var model))
        {
            // Once for all parts with this value.
            if (!_gaps.Exists(gap => gap.Kind == GapKind.Model && part.Value.Equals(gap.Subject, StringComparison.OrdinalIgnoreCase)))
            {
                _gaps.Add(new(GapKind.Model, part.Value, $"There is no model for {part.Value}."));
            }
        }
        else if (model.Kind != kind)
        {
            _gaps.Add(new(
                GapKind.Model, part.Value, $"The model for {part.Value} is that of {Describe(model.Kind)}, but {name} is {Describe(kind)}."));
        }
        else
        {
            _elements.Add(element(model));
        }
    }

    /// <summary>
    /// An inductor is a short circuit for a direct current. In a loop with only sources and other inductors nothing says how
    /// large that current is. A simulator gives one all the same.
    /// </summary>
    private void AddShortedInductors()
    {
        var shorted = new UnionFind<string>();
        foreach (var source in Sources)
        {
            shorted.Join(source.Net, Ground);
        }

        foreach (var supply in Supplies.Where(supply => supply.Kind == SupplyKind.Voltage))
        {
            shorted.Join(supply.Positive, supply.Negative);
        }

        _gaps.AddRange(_elements.OfType<Inductor>()
            .Where(inductor => !shorted.Join(inductor.From.Net, inductor.To.Net))
            .Select(inductor => new CircuitGap(
                GapKind.Schematic,
                inductor.Name,
                $"Nothing limits the direct current through {inductor.Name}: it is in a loop of only inductors and sources. Put its resistance in series.")));
    }

    /// <summary>
    /// Nets that no direct current can reach have no voltage that follows from the circuit. A simulator gives one all the same.
    /// </summary>
    private void AddFloatingNets(HashSet<string> labels)
    {
        var groups = Nets.Where(net => _conducting.GroupOf(net) != _conducting.GroupOf(Reference)).GroupBy(_conducting.GroupOf);
        foreach (var nets in groups.Select(group => group.ToList()))
        {
            _gaps.Add(nets.Find(labels.Contains) is { } labelled
                ? new(GapKind.Source, labelled, $"No direct current can reach {labelled}. Put a source on it, such as 0 V.")
                : new(GapKind.Schematic, null, $"No direct current can reach {nets[0]}, so its voltage is not known."));
        }
    }

    private static string Describe(ModelKind kind) => kind switch
    {
        ModelKind.Npn => "an NPN",
        ModelKind.Pnp => "a PNP",
        _ => "a diode",
    };
}
