using System.Globalization;

namespace Manhattan.Domain.Simulation;

/// <summary>The stops of every series: the same from 1 up to 10 in every decade.</summary>
internal static class RoundNumbers
{
    private static readonly double[] OneTwoFive = [1, 2, 5];
    private static readonly double[] E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];
    private static readonly double[] E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];

    private static readonly double[] E24 =
    [
        1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
    ];

    public static string Name(this SweepSeries series) => series == SweepSeries.OneTwoFive ? "1–2–5" : series.ToString();

    /// <summary>The numbers of a series from the start to the end, up or down, both above 0. Those two only when they are in it.</summary>
    public static IEnumerable<double> Between(double start, double end, SweepSeries series)
    {
        // Without what a formula adds by rounding, as with 0.1 + 0.2.
        var (first, last) = (Quantity.Rounded(Math.Min(start, end)), Quantity.Rounded(Math.Max(start, end)));
        var up = from decade in Enumerable.Range(DecadeOf(first), DecadeOf(last) - DecadeOf(first) + 1)
                 from stop in StopsOf(series)
                 let value = double.Parse(string.Create(CultureInfo.InvariantCulture, $"{stop}e{decade}"), CultureInfo.InvariantCulture)
                 where value >= first && value <= last
                 select value;
        return end >= start ? up : up.Reverse();
    }

    private static double[] StopsOf(SweepSeries series) => series switch
    {
        SweepSeries.OneTwoFive => OneTwoFive,
        SweepSeries.E6 => E6,
        SweepSeries.E12 => E12,
        _ => E24,
    };

    /// <summary>The power of ten below a value: 1 for 47. From how it is written, as a logarithm can round to the wrong side.</summary>
    private static int DecadeOf(double value) =>
        int.Parse(value.ToString("E16", CultureInfo.InvariantCulture).Split('E')[1], CultureInfo.InvariantCulture);
}
