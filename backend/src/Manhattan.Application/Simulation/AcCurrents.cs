using System.Numerics;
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
