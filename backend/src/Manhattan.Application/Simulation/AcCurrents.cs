using System.Numerics;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// The small currents through the parts. Those of resistors, capacitors and inductors follow from the voltages here, so
/// that the simulator can be checked with them.
/// </summary>
internal static class AcCurrents
{
    /// <summary>What an excitation is as a number: its amplitude with its phase.</summary>
    public static Complex SignalOf(Excitation excitation) =>
        Complex.FromPolarCoordinates(excitation.Amplitude, excitation.Phase * Math.PI / 180);

    /// <summary>Above -180° and up to 180°.</summary>
    public static double DegreesOf(Complex value)
    {
        var degrees = value.Phase * 180 / Math.PI;
        return degrees <= -180 ? 180 : degrees;
    }

    /// <summary>What flows into the parts at one frequency, by pin. At a wiper that is of both halves together.</summary>
    public static IReadOnlyDictionary<PinId, Complex> IntoPins(Circuit circuit, Excitation excitation, AcWaves waves, int k)
    {
        var into = new Dictionary<PinId, Complex>();
        void Add(Terminal at, Complex amps) => into[at.Pin] = into.GetValueOrDefault(at.Pin) + amps;
        foreach (var element in circuit.Elements)
        {
            if (element is Transistor transistor)
            {
                var amps = waves.TransistorAmps[transistor.Name];
                Add(transistor.Collector, amps.Collector[k]);
                Add(transistor.Base, amps.Base[k]);
                Add(transistor.Emitter, amps.Emitter[k]);
                continue;
            }

            var (from, to) = EndsOf(element);
            var through = Through(element, excitation, waves)[k];
            Add(from, through);
            Add(to, -through);
        }

        return into;
    }

    /// <summary>The terminals between which the current of an element counts. Not for a transistor, that has three.</summary>
    public static (Terminal From, Terminal To) EndsOf(CircuitElement element) => element switch
    {
        Resistor resistor => (resistor.From, resistor.To),
        Capacitor capacitor => (capacitor.From, capacitor.To),
        Inductor inductor => (inductor.From, inductor.To),
        CurrentSource source => (source.From, source.To),
        Diode diode => (diode.Anode, diode.Cathode),

        // Left out it would also be left out of the balance, and then nobody would notice.
        _ => throw new ArgumentOutOfRangeException(nameof(element), $"It is not known between what {element.Name} is."),
    };

    /// <summary>The voltage between two terminals at every frequency.</summary>
    public static Complex[] Between(Terminal from, Terminal to, AcWaves waves) =>
        [.. waves.Volts[from.Net].Zip(waves.Volts[to.Net], (a, b) => a - b)];

    /// <summary>From the first terminal to the second. Not for a transistor, that has three.</summary>
    public static Complex[] Through(CircuitElement element, Excitation excitation, AcWaves waves)
    {
        switch (element)
        {
            case Resistor resistor:
                return Times(resistor, resistor.From, resistor.To, waves);
            case Capacitor capacitor:
                return Times(capacitor, capacitor.From, capacitor.To, waves);
            case Inductor inductor:
                return Times(inductor, inductor.From, inductor.To, waves);
            case Diode diode:
                return waves.DiodeAmps[diode.Name];
            case CurrentSource source:
                var isExcited = (excitation.Kind, excitation.Subject) == (ExcitationKind.Current, source.Name);
                return [.. Enumerable.Repeat(isExcited ? SignalOf(excitation) : Complex.Zero, waves.Hertz.Count)];
            default:
                throw new ArgumentOutOfRangeException(nameof(element), $"It is not known what flows through {element.Name}.");
        }
    }

    /// <summary>How well it conducts at a frequency. Null for what does not only follow from its value.</summary>
    public static Complex? AdmittanceOf(CircuitElement element, double hertz)
    {
        var omega = 2 * Math.PI * hertz;
        return element switch
        {
            Resistor resistor => 1 / resistor.Ohms,
            Capacitor capacitor => new Complex(0, omega * capacitor.Farads),
            Inductor inductor => new Complex(0, -1 / (omega * inductor.Henries)),
            _ => null,
        };
    }

    private static Complex[] Times(CircuitElement element, Terminal from, Terminal to, AcWaves waves) =>
        [.. Between(from, to, waves).Zip(waves.Hertz, (volts, hertz) => volts * AdmittanceOf(element, hertz)!.Value)];
}
