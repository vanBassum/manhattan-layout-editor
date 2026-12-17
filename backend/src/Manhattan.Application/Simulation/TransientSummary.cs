namespace Manhattan.Application.Simulation;

/// <summary>
/// Which steps of a long measurement to give when all of them are too many. Of every stretch of time they are the first, the
/// lowest, the highest and the last of each curve. So a short peak is always there, and nothing is made up.
/// </summary>
internal static class TransientSummary
{
    /// <summary>With fewer stretches a curve cannot be recognized.</summary>
    private const int LeastStretches = 10;

    /// <returns>The places of the steps, in order.</returns>
    public static IReadOnlyList<int> Of(double[] seconds, double?[][] curves, int mostPoints)
    {
        if (seconds.Length <= mostPoints)
        {
            return [.. Enumerable.Range(0, seconds.Length)];
        }

        var stretches = Math.Max(LeastStretches, mostPoints / (2 + (2 * curves.Length)));
        var (length, places, first) = ((seconds[^1] - seconds[0]) / stretches, new SortedSet<int>(), 0);
        for (var stretch = 1; stretch <= stretches && first < seconds.Length; stretch++)
        {
            var next = first;
            while (next < seconds.Length && (stretch == stretches || seconds[next] < seconds[0] + (stretch * length)))
            {
                next++;
            }

            if (next == first)
            {
                continue;
            }

            places.Add(first);
            places.Add(next - 1);
            foreach (var curve in curves)
            {
                var (lowest, highest) = (first, first);
                for (var k = first; k < next; k++)
                {
                    lowest = curve[k] is { } low && !(curve[lowest] <= low) ? k : lowest;
                    highest = curve[k] is { } high && !(curve[highest] >= high) ? k : highest;
                }

                places.Add(lowest);
                places.Add(highest);
            }

            first = next;
        }

        return [.. places];
    }
}
