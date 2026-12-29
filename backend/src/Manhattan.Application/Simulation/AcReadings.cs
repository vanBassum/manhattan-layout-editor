using System.Numerics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// The readings of a small signal, by the same names as those of a circuit at rest. Only voltages and currents: a power, a
/// current gain or a state has no small signal.
/// </summary>
internal sealed class AcReadings(Circuit circuit, Excitation excitation, AcWaves waves)
{
    /// <summary>
    /// As a part of the largest amplitude in the circuit. Below this it is the rounding of the simulator, so a net that has no
    /// signal, such as that of a supply, gets no phase.
    /// </summary>
    private const double Silence = 1e-15;

    /// <param name="Of">The part or the net.</param>
    private sealed record Definition(string Of, AvailableReading Reading, Func<AcReadings, Complex[]> Values);

    private readonly Dictionary<string, Definition> _definitions = DefinitionsOf(circuit).ToDictionary(definition => definition.Reading.Name);
    private double[]? _loudestVolts;
    private double[]? _loudestAmps;

    public int Count => waves.Hertz.Count;

    public double HertzAt(int k) => waves.Hertz[k];

    public static IReadOnlyList<AvailableReading> AvailableIn(Circuit circuit) => [.. DefinitionsOf(circuit).Select(definition => definition.Reading)];

    public string UnitOf(string name) => _definitions[name].Reading.Unit;

    /// <returns>Null where there is no signal.</returns>
    public Complex?[] Audible(string name)
    {
        var (values, loudest) = (_definitions[name].Values(this), LoudestOf(UnitOf(name)));
        return [.. values.Zip(loudest, (value, most) => value.Magnitude > Silence * most ? value : (Complex?)null)];
    }

    public bool IsAudible(Complex value, string unit, int k) => value.Magnitude > Silence * LoudestOf(unit)[k];

    /// <summary>Everything at one frequency, with the amplitude as its value. Without a signal that is 0, without a phase.</summary>
    public IReadOnlyList<MeasuredThing> ThingsAt(int k) =>
    [
        .. from definition in _definitions.Values
           group definition by (definition.Reading.Group, definition.Of) into thing
           select MeasuredThing.Of(thing.Key.Group, thing.Key.Of, [.. thing.Select(definition => At(definition.Reading, k))]),
    ];

    private NamedReading At(AvailableReading reading, int k)
    {
        var value = Audible(reading.Name)[k] ?? Complex.Zero;
        return new(
            reading.Name,
            reading.Label,
            OperatingPointReadings.Short(value.Magnitude),
            reading.Unit,
            Phase: value == Complex.Zero ? null : OperatingPointReadings.Short(AcCurrents.DegreesOf(value)));
    }

    /// <summary>The largest amplitude in the circuit of anything with this unit, at every frequency.</summary>
    private double[] LoudestOf(string unit) => unit == "V"
        ? _loudestVolts ??= Loudest(waves.Volts.Values)
        : _loudestAmps ??= Loudest(
            circuit.Elements.Where(element => element is not Transistor).Select(Through)
                .Concat(waves.SupplyAmps.Values)
                .Concat(waves.TransistorAmps.Values.SelectMany(amps => new[] { amps.Collector, amps.Base, amps.Emitter })));

    private double[] Loudest(IEnumerable<Complex[]> curves)
    {
        var loudest = new double[Count];
        foreach (var curve in curves)
        {
            for (var k = 0; k < Count; k++)
            {
                loudest[k] = Math.Max(loudest[k], curve[k].Magnitude);
            }
        }

        return loudest;
    }

    private Complex[] Through(CircuitElement element) => AcCurrents.Through(element, excitation, waves);

    private Complex[] Between(Terminal from, Terminal to) => AcCurrents.Between(from, to, waves);

    private static IEnumerable<Definition> DefinitionsOf(Circuit circuit) =>
    [
        .. circuit.Elements.OfType<Transistor>().SelectMany(transistor => new Definition[]
        {
            new(transistor.Name, new(ReadingGroup.Transistors, $"Ic({transistor.Name})", "Ic", "A"), readings => readings.Waves.TransistorAmps[transistor.Name].Collector),
            new(transistor.Name, new(ReadingGroup.Transistors, $"Ib({transistor.Name})", "Ib", "A"), readings => readings.Waves.TransistorAmps[transistor.Name].Base),
            new(transistor.Name, new(ReadingGroup.Transistors, $"Vce({transistor.Name})", "Vce", "V"), readings => readings.Between(transistor.Collector, transistor.Emitter)),
            new(transistor.Name, new(ReadingGroup.Transistors, $"Vbe({transistor.Name})", "Vbe", "V"), readings => readings.Between(transistor.Base, transistor.Emitter)),
        }),
        .. circuit.Elements.OfType<Diode>().SelectMany(diode => OfPart(ReadingGroup.Diodes, diode, diode.Anode, diode.Cathode)),
        .. circuit.Nets.Select(net => new Definition(net, new(ReadingGroup.Nets, net, "Voltage", "V"), readings => readings.Waves.Volts[net])),
        .. circuit.Elements.OfType<Resistor>().SelectMany(resistor => OfPart(ReadingGroup.Resistors, resistor, resistor.From, resistor.To)),
        .. circuit.Elements.OfType<Capacitor>().SelectMany(capacitor => OfPart(ReadingGroup.Capacitors, capacitor, capacitor.From, capacitor.To)),
        .. circuit.Elements.OfType<Inductor>().SelectMany(inductor => OfPart(ReadingGroup.Inductors, inductor, inductor.From, inductor.To)),

        // Its voltage is what it needs to drive its current, so the other way around.
        .. circuit.Elements.OfType<CurrentSource>().SelectMany(source => new[]
        {
            Voltage(ReadingGroup.CurrentSources, source.Name, source.To, source.From),
            Current(ReadingGroup.CurrentSources, source.Name, readings => readings.Through(source)),
        }),
        .. circuit.Supplies.SelectMany(supply => new Definition[]
        {
            Voltage(ReadingGroup.Supplies, supply.Name, supply.Positive, supply.Negative),
            new(supply.Name, new(ReadingGroup.Supplies, $"{supply.Name}.Current", "Current", "A"), readings => readings.Waves.SupplyAmps[supply.Name]),
        }),
        .. circuit.Meters.Where(meter => circuit.HasNet(meter.Positive) && circuit.HasNet(meter.Negative))
            .Select(meter => Voltage(ReadingGroup.Meters, meter.Name, meter.Positive, meter.Negative)),
    ];

    private AcWaves Waves => waves;

    private static Definition[] OfPart(ReadingGroup group, CircuitElement element, Terminal from, Terminal to) =>
        [Voltage(group, element.Name, from, to), Current(group, element.Name, readings => readings.Through(element))];

    private static Definition Voltage(ReadingGroup group, string name, Terminal from, Terminal to) =>
        new(name, new(group, $"V({name})", "Voltage", "V"), readings => readings.Between(from, to));

    /// <summary>Of an instrument.</summary>
    private static Definition Voltage(ReadingGroup group, string name, string positive, string negative) =>
        new(name, new(group, $"{name}.Voltage", "Voltage", "V"), readings => [.. readings.Waves.Volts[positive].Zip(readings.Waves.Volts[negative], (a, b) => a - b)]);

    private static Definition Current(ReadingGroup group, string name, Func<AcReadings, Complex[]> of) =>
        new(name, new(group, $"I({name})", "Current", "A"), of);
}
