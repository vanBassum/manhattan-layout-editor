namespace Manhattan.Domain.Simulation;

/// <summary>The average over the time. The steps of a measurement are not equally long, so it is not that of the values.</summary>
public static class TimeAverage
{
    /// <param name="seconds">When each step is.</param>
    /// <param name="value">At every step. In between it goes in a straight line.</param>
    /// <param name="from">Not before the first step. It can be between two of them.</param>
    /// <param name="to">Not after the last step.</param>
    public static double Of(double[] seconds, Func<int, double> value, double from, double to) =>
        Of(seconds, value, from, to, (a, b) => (a + b) / 2);

    /// <summary>Of the square of the value: a voltage or a current that changes is worth its root.</summary>
    /// <inheritdoc cref="Of(double[], Func{int, double}, double, double)"/>
    public static double OfSquare(double[] seconds, Func<int, double> value, double from, double to) =>
        Of(seconds, value, from, to, (a, b) => ((a * a) + (a * b) + (b * b)) / 3);

    /// <param name="between">The average of a straight line from one value to the next.</param>
    private static double Of(double[] seconds, Func<int, double> value, double from, double to, Func<double, double, double> between)
    {
        var (time, last) = (from, ValueAt(from));
        if (!(from < to))
        {
            return between(last, last);
        }

        var area = 0.0;
        for (var k = After(from); k < seconds.Length && seconds[k] < to; k++)
        {
            Add(seconds[k], value(k));
        }

        Add(to, ValueAt(to));
        return area / (to - from);

        void Add(double at, double next)
        {
            area += (at - time) * between(last, next);
            (time, last) = (at, next);
        }

        double ValueAt(double at)
        {
            var next = After(at);
            if (next == 0 || next == seconds.Length)
            {
                return value(Math.Min(next, seconds.Length - 1));
            }

            var part = (at - seconds[next - 1]) / (seconds[next] - seconds[next - 1]);
            return value(next - 1) + (part * (value(next) - value(next - 1)));
        }

        int After(double at)
        {
            var place = Array.BinarySearch(seconds, at);
            return place < 0 ? ~place : place + 1;
        }
    }
}
