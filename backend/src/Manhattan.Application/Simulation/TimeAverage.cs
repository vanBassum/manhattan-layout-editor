namespace Manhattan.Application.Simulation;

/// <summary>The average over the time. The steps are not equally long, so it is not that of the values.</summary>
internal static class TimeAverage
{
    /// <returns>With a straight line between two steps. Null when a value is missing.</returns>
    public static double? Of(double[] seconds, double?[] values)
    {
        if (Array.Exists(values, value => value is null))
        {
            return null;
        }

        if (values.Length == 1)
        {
            return values[0];
        }

        var area = 0.0;
        for (var k = 1; k < seconds.Length; k++)
        {
            area += (seconds[k] - seconds[k - 1]) * (values[k]!.Value + values[k - 1]!.Value) / 2;
        }

        return area / (seconds[^1] - seconds[0]);
    }
}
