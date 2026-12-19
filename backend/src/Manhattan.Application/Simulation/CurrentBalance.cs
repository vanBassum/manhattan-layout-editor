using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// The net on which a solution is the most wrong. Everything that flows into a net flows out of it, so what is left of the
/// sum of all its currents is an error. The currents of resistors follow from the voltages here, so this does not only
/// repeat what the simulator says.
/// </summary>
/// <param name="Rest">What is left of the sum, in A.</param>
/// <param name="Allowed">How much that may be.</param>
public sealed record CurrentBalance(string Net, double Rest, double Allowed)
{
    private const double AllowedAmps = 1e-9;

    /// <summary>Of the largest current on the net.</summary>
    private const double AllowedPart = 1e-4;

    public bool IsRight => Rest <= Allowed;

    public static CurrentBalance WorstOf(Circuit circuit, Solution solution)
    {
        var currents = PinCurrents.Of(circuit, solution).Select(current => (current.At.Net, current.Amps))
            .Concat(circuit.Sources.Select(source => (source.Net, Amps: -solution.SourceAmps[source.Net])))
            .Concat(circuit.Supplies.SelectMany(supply => new[]
            {
                (Net: supply.Positive, Amps: -solution.SupplyAmps[supply.Name]),
                (Net: supply.Negative, Amps: solution.SupplyAmps[supply.Name]),
            }))
            .Where(current => current.Net != Circuit.Ground && current.Net != circuit.Reference);
        return currents.GroupBy(current => current.Net, current => current.Amps)
            .Select(net => new CurrentBalance(
                net.Key, Math.Abs(net.Sum()), Math.Max(AllowedAmps, AllowedPart * net.Max(Math.Abs))))
            .MaxBy(balance => balance.Rest / balance.Allowed)!;
    }
}
