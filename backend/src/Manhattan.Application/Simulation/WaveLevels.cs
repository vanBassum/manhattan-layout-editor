namespace Manhattan.Application.Simulation;

/// <summary>
/// The low and the high level of a curve: where it is most of the time in its lower and in its upper half. So what it goes
/// beyond a level does not make the level another one. When it stays nowhere, such as a sine, they are its lowest and highest.
/// </summary>
internal sealed record WaveLevels(double Low, double High, double Lowest, double Highest, bool StaysLow, bool StaysHigh)
{
    /// <summary>How many parts of its height are told apart. It has to be even: a half of them is above the middle.</summary>
    private const int Parts = 200;

    /// <summary>Of the time in its half, to call it a level. At the top of a sine it is less.</summary>
    private const double Stay = 0.15;

    /// <returns>Null when it does not change.</returns>
    public static WaveLevels? Of(double[] seconds, double[] values, double from)
    {
        var first = Array.BinarySearch(seconds, from);
        first = Math.Max(0, first < 0 ? ~first - 1 : first);
        var (lowest, highest) = (double.PositiveInfinity, double.NegativeInfinity);
        for (var k = first; k < values.Length; k++)
        {
            (lowest, highest) = (Math.Min(lowest, values[k]), Math.Max(highest, values[k]));
        }

        var part = (highest - lowest) / Parts;
        if (!(part > 0))
        {
            return null;
        }

        // How long it is in each part, and the sum of its values there.
        var (time, sum) = (new double[Parts], new double[Parts]);
        for (var k = first + 1; k < values.Length; k++)
        {
            var (low, high, length) = (Math.Min(values[k - 1], values[k]), Math.Max(values[k - 1], values[k]), seconds[k] - seconds[k - 1]);
            var (start, end) = (PartOf(low), PartOf(high));
            for (var at = start; at <= end; at++)
            {
                var (bottom, top) = (Math.Max(low, lowest + (at * part)), Math.Min(high, lowest + ((at + 1) * part)));
                var inside = start == end ? length : length * Math.Max(0, top - bottom) / (high - low);
                time[at] += inside;
                sum[at] += inside * (start == end ? low + high : bottom + top) / 2;
            }
        }

        var (down, up) = (LevelIn(0), LevelIn(Parts / 2));
        return new(down ?? lowest, up ?? highest, lowest, highest, down is not null, up is not null);

        int PartOf(double value) => Math.Clamp((int)((value - lowest) / part), 0, Parts - 1);

        double? LevelIn(int half)
        {
            var most = Enumerable.Range(half, Parts / 2).MaxBy(at => time[at]);
            return time[most] > Stay * Enumerable.Range(half, Parts / 2).Sum(at => time[at]) ? sum[most] / time[most] : null;
        }
    }
}
