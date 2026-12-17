using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// Whether every capacitor and inductor did from step to step what its value says. That does not follow from the currents
/// on the nets, so a wrong value or a skipped piece of time would otherwise stay unseen.
/// </summary>
internal static class StorageLaw
{
    /// <summary>Of the largest value that there is at all.</summary>
    private const double AllowedPart = 1e-4;

    private const double AllowedAmps = 1e-9;
    private const double AllowedVolts = 1e-6;

    /// <summary>How far a voltage or a current can be off by rounding, as a part of it.</summary>
    private const double Rounding = 1e-15;

    /// <summary>What rounding makes of nothing: in a very short step a large capacitor needs a lot of current for the last digit of its voltage.</summary>
    /// <param name="size">In F or H.</param>
    /// <param name="stored">The voltages at its ends together, or the current.</param>
    public static double RoundingOf(double size, double stored, double step) => Rounding * size / step * stored;

    /// <returns>The first that did something else, and when. Null when none did.</returns>
    public static (string Element, double Seconds)? BrokenIn(Circuit circuit, TransientSolution solution, IntegrationMethod method)
    {
        foreach (var element in circuit.Elements)
        {
            var seconds = element switch
            {
                // The current is how fast the voltage changes, and for an inductor the other way around.
                Capacitor capacitor => FirstBreak(
                    solution.Seconds,
                    solution.Volts[capacitor.From.Net],
                    solution.Volts[capacitor.To.Net],
                    solution.CapacitorAmps[capacitor.Name],
                    null,
                    capacitor.Farads,
                    AllowedAmps,
                    method),
                Inductor inductor => FirstBreak(
                    solution.Seconds,
                    solution.InductorAmps[inductor.Name],
                    null,
                    solution.Volts[inductor.From.Net],
                    solution.Volts[inductor.To.Net],
                    inductor.Henries,
                    AllowedVolts,
                    method),
                _ => null,
            };
            if (seconds is { } at)
            {
                return (element.Name, at);
            }
        }

        return null;
    }

    /// <summary>The first moment at which the flow is not how fast the stored amount changes.</summary>
    /// <param name="stored">Less <paramref name="storedBelow"/>, when there is one.</param>
    /// <param name="flow">Less <paramref name="flowBelow"/>, when there is one.</param>
    private static double? FirstBreak(
        double[] seconds, double[] stored, double[]? storedBelow, double[] flow, double[]? flowBelow, double size, double least, IntegrationMethod method)
    {
        double Stored(int k) => storedBelow is null ? stored[k] : stored[k] - storedBelow[k];
        double Flow(int k) => flowBelow is null ? flow[k] : flow[k] - flowBelow[k];
        var largest = 0.0;
        for (var k = 0; k < seconds.Length; k++)
        {
            largest = Math.Max(largest, Math.Abs(Flow(k)));
        }

        for (var k = 1; k < seconds.Length; k++)
        {
            var step = seconds[k] - seconds[k - 1];
            var mean = size * (Stored(k) - Stored(k - 1)) / step;

            // After a sudden change the simulator takes a simpler step first.
            var off = Math.Min(Math.Abs(mean - Flow(k)), method == IntegrationMethod.Gear ? OfGear(k, step) : Math.Abs(mean - ((Flow(k) + Flow(k - 1)) / 2)));
            var rounding = RoundingOf(size, Math.Abs(stored[k]) + Math.Abs(storedBelow?[k] ?? 0), step);
            if (!(off <= Math.Max(least, AllowedPart * largest) + rounding))
            {
                return seconds[k];
            }
        }

        return null;

        // How steep the parabola through the last three steps is at the last of them.
        double OfGear(int k, double step)
        {
            if (k < 2)
            {
                return double.PositiveInfinity;
            }

            var before = seconds[k - 1] - seconds[k - 2];
            var (last, earlier) = ((Stored(k) - Stored(k - 1)) / step, (Stored(k - 1) - Stored(k - 2)) / before);
            return Math.Abs((size * (last + (step * (last - earlier) / (step + before)))) - Flow(k));
        }
    }
}
