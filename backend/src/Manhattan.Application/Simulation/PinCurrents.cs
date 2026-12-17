using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What flows into each part at each of its pins.</summary>
internal static class PinCurrents
{
    /// <returns>The wiper of a trimmer is in there twice, once for each half.</returns>
    public static IEnumerable<(Terminal At, double Amps)> Of(Circuit circuit, Solution solution) =>
        circuit.Elements.SelectMany(element => Into(element, solution));

    private static (Terminal At, double Amps)[] Into(CircuitElement element, Solution solution)
    {
        switch (element)
        {
            case Resistor resistor:
                var through = (solution.Volts[resistor.From.Net] - solution.Volts[resistor.To.Net]) / resistor.Ohms;
                return [(resistor.From, through), (resistor.To, -through)];
            case CurrentSource source:
                return [(source.From, source.Amps), (source.To, -source.Amps)];
            case Inductor inductor:
                return [(inductor.From, solution.InductorAmps[inductor.Name]), (inductor.To, -solution.InductorAmps[inductor.Name])];
            case Diode diode:
                return [(diode.Anode, solution.DiodeAmps[diode.Name]), (diode.Cathode, -solution.DiodeAmps[diode.Name])];
            case Transistor transistor:
                var amps = solution.TransistorAmps[transistor.Name];
                return [(transistor.Collector, amps.Collector), (transistor.Base, amps.Base), (transistor.Emitter, amps.Emitter)];
            case Capacitor:
                return []; // it lets no direct current through
            default:
                // Left out it would also be left out of the balance, and then nobody would notice.
                throw new ArgumentOutOfRangeException(nameof(element), $"It is not known what flows through {element.Name}.");
        }
    }
}
