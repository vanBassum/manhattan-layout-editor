using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// The readings of a circuit over the time, by the same names as at rest. There is more to tell than at rest: something
/// flows through a capacitor, and a capacitor and an inductor take power and give it back.
/// </summary>
internal sealed class TransientReadings(DrivenCircuit driven, TransientSolution solution)
{
    private readonly Dictionary<string, CircuitElement> _elements = driven.Circuit.Elements.ToDictionary(element => element.Name);

    /// <summary>What can be read of a circuit, without measuring.</summary>
    public static IReadOnlyList<AvailableReading> AvailableIn(Circuit circuit)
    {
        var nothing = AvailableReading.Nothing(circuit) with
        {
            CapacitorAmps = circuit.Elements.OfType<Capacitor>().ToDictionary(capacitor => capacitor.Name, _ => 0.0),
        };
        return AvailableReading.Of(MeasuredThing.Of(OperatingPointReadings.Of(circuit, nothing), isOverTime: true));
    }

    /// <summary>The nets, the elements and the supplies that a reading is made of.</summary>
    public static IEnumerable<string> PartsOf(AvailableReading reading, Circuit circuit)
    {
        var name = SubjectOf(reading);
        return reading.Group switch
        {
            ReadingGroup.Nets => [name],
            ReadingGroup.Supplies => circuit.Supplies.First(supply => supply.Name == name) is var supply ? [name, supply.Positive, supply.Negative] : [],
            ReadingGroup.Meters => circuit.Meters.First(meter => meter.Name == name) is var meter ? new[] { meter.Positive, meter.Negative }.Where(circuit.HasNet) : [],
            _ => [name, .. PinCurrents.TerminalsOf(circuit.Elements.First(element => element.Name == name)).Select(terminal => terminal.Net)],
        };
    }

    /// <summary>What flows into each part at each of its pins, at every step.</summary>
    /// <returns>The wiper of a trimmer is in there twice, once for each half.</returns>
    public static IEnumerable<(Terminal At, Func<int, double> Amps)> CurrentsInto(Circuit circuit, TransientSolution solution, TransientReadings readings)
    {
        foreach (var element in circuit.Elements)
        {
            if (element is Transistor transistor)
            {
                var amps = solution.TransistorAmps[transistor.Name];
                yield return (transistor.Collector, At(amps.Collector));
                yield return (transistor.Base, At(amps.Base));
                yield return (transistor.Emitter, At(amps.Emitter));
                continue;
            }

            var ((from, to), through) = (PinCurrents.EndsOf(element), readings.Through(element));
            yield return (from, through);
            yield return (to, k => -through(k));
        }
    }

    /// <summary>A reading at every step. Null where it has no value, such as the current gain of a transistor without current.</summary>
    public double?[] CurveOf(AvailableReading reading)
    {
        var value = ValueOf(reading);
        var curve = new double?[solution.Seconds.Length];
        for (var k = 0; k < curve.Length; k++)
        {
            curve[k] = value(k);
        }

        return curve;
    }

    /// <summary>From its first terminal to its second, at every step. Not for a transistor, that has three.</summary>
    public Func<int, double> Through(CircuitElement element)
    {
        switch (element)
        {
            case Resistor resistor:
                var across = Between(resistor.From, resistor.To);
                return k => across(k) / resistor.Ohms;
            case CurrentSource source:
                return driven.SignalOf(source) is { } signal
                    ? k => signal.ValueAt(solution.Seconds[k], source.Amps, driven.Start)
                    : _ => source.Amps;
            case Capacitor:
                return At(solution.CapacitorAmps[element.Name]);
            case Inductor:
                return At(solution.InductorAmps[element.Name]);
            case Diode:
                return At(solution.DiodeAmps[element.Name]);
            default:
                throw new ArgumentOutOfRangeException(nameof(element), $"It is not known what flows through {element.Name}.");
        }
    }

    public Func<int, double> Between(Terminal from, Terminal to) => Between(from.Net, to.Net);

    private Func<int, double> Between(string from, string to)
    {
        var (a, b) = (solution.Volts[from], solution.Volts[to]);
        return k => a[k] - b[k];
    }

    private Func<int, double?> ValueOf(AvailableReading reading)
    {
        var name = SubjectOf(reading);
        switch (reading)
        {
            case { Group: ReadingGroup.Nets }:
                return Some(At(solution.Volts[name]));
            case { Group: ReadingGroup.Supplies }:
                var supply = driven.Circuit.Supplies.First(supply => supply.Name == name);
                var (kept, delivered) = (Between(supply.Positive, supply.Negative), At(solution.SupplyAmps[name]));
                return Some(reading.Unit switch { "V" => kept, "A" => delivered, _ => Times(kept, delivered) });
            case { Group: ReadingGroup.Meters }:
                var meter = driven.Circuit.Meters.First(meter => meter.Name == name);
                return driven.Circuit.HasNet(meter.Positive) && driven.Circuit.HasNet(meter.Negative)
                    ? Some(Between(meter.Positive, meter.Negative))
                    : _ => null;
            case { Group: ReadingGroup.Transistors }:
                return OfTransistor((Transistor)_elements[name], reading.Label);
            default:
                var element = _elements[name];
                var (from, to) = PinCurrents.EndsOf(element);

                // A source that drives a current needs a voltage the other way around.
                var volts = element is CurrentSource ? Between(to, from) : Between(from, to);
                return Some(reading.Unit switch { "V" => volts, "A" => Through(element), _ => Times(volts, Through(element)) });
        }
    }

    private Func<int, double?> OfTransistor(Transistor transistor, string label)
    {
        var amps = solution.TransistorAmps[transistor.Name];
        var (vce, vbe) = (Between(transistor.Collector, transistor.Emitter), Between(transistor.Base, transistor.Emitter));
        return label switch
        {
            "Ic" => Some(At(amps.Collector)),
            "Ib" => Some(At(amps.Base)),
            "Vce" => Some(vce),
            "Vbe" => Some(vbe),
            "β" => k => TransistorReading.GainOf(amps.Collector[k], amps.Base[k]),
            _ => k => (vce(k) * amps.Collector[k]) + (vbe(k) * amps.Base[k]),
        };
    }

    private static Func<int, double> At(double[] values) => k => values[k];

    private static Func<int, double> Times(Func<int, double> a, Func<int, double> b) => k => a(k) * b(k);

    private static Func<int, double?> Some(Func<int, double> value) => k => value(k);

    /// <summary>What a reading is of: Q2 in "Ic(Q2)", V1 in "V1.Current", and VOUT in "VOUT".</summary>
    private static string SubjectOf(AvailableReading reading) => reading.Group switch
    {
        ReadingGroup.Nets => reading.Name,
        ReadingGroup.Supplies or ReadingGroup.Meters => reading.Name[..reading.Name.LastIndexOf('.')],
        _ => reading.Name[(reading.Name.IndexOf('(', StringComparison.Ordinal) + 1)..^1],
    };
}
