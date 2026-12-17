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

    /// <summary>The nets and the elements that a reading is made of.</summary>
    public static IEnumerable<string> PartsOf(AvailableReading reading, Circuit circuit)
    {
        var name = SubjectOf(reading);
        return reading.Group is ReadingGroup.Nets or ReadingGroup.Sources
            ? [name]
            : [name, .. PinCurrents.TerminalsOf(circuit.Elements.First(element => element.Name == name)).Select(terminal => terminal.Net)];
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

    public Func<int, double> Between(Terminal from, Terminal to)
    {
        var (a, b) = (solution.Volts[from.Net], solution.Volts[to.Net]);
        return k => a[k] - b[k];
    }

    private Func<int, double?> ValueOf(AvailableReading reading)
    {
        var name = SubjectOf(reading);
        switch (reading)
        {
            case { Group: ReadingGroup.Nets }:
                return Some(At(solution.Volts[name]));
            case { Group: ReadingGroup.Sources }:
                var amps = At(solution.SourceAmps[name]);
                return reading.Unit == "A" ? Some(amps) : Some(Times(At(solution.Volts[name]), amps));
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

    /// <summary>The net or the element in the name of a reading: Q2 in "Ic(Q2)", and VOUT in "VOUT".</summary>
    private static string SubjectOf(AvailableReading reading) => reading.Group == ReadingGroup.Nets
        ? reading.Name
        : reading.Name[(reading.Name.IndexOf('(', StringComparison.Ordinal) + 1)..^1];
}
