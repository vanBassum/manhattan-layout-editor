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
            case Diode diode:
                return [(diode.Anode, solution.DiodeAmps[diode.Name]), (diode.Cathode, -solution.DiodeAmps[diode.Name])];
            case Transistor transistor:
                var amps = solution.TransistorAmps[transistor.Name];
                return [(transistor.Collector, amps.Collector), (transistor.Base, amps.Base), (transistor.Emitter, amps.Emitter)];
            default:
                return []; // a capacitor lets no direct current through
        }
    }
}
