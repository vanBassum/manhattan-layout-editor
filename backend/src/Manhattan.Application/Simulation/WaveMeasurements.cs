using System.ComponentModel;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// What an oscilloscope measures of a curve. It is of every step of the measurement, whatever part of it somebody looks at.
/// A value that would not mean anything is null: the frequency of what does not repeat, the edges of what has none.
/// </summary>
/// <param name="From">In s. What is an average or a level is from here: the last period in which all signals repeat, or everything when there is none.</param>
/// <param name="To">In s.</param>
public sealed record WaveMeasurements(
    double From,
    double To,
    [property: Description("From the lowest to the highest of everything that was measured.")] double PeakToPeak,
    double Mean,
    double Rms,
    [property: Description("Of the curve itself, in Hz. Null when it does not repeat evenly.")] double? Hertz,
    [property: Description("In s.")] double? Period,
    [property: Description("The part of a period that it is above the middle, in percent.")] double? DutyCycle,
    [property: Description("From 10% to 90% of the way between its levels, in s. Of the last edge that is all there.")] double? Rise,
    [property: Description("From 90% to 10%, in s.")] double? Fall,
    [property: Description("How far it goes above its high level, in percent of the distance between its levels. Null when it does not stay at a level.")] double? Overshoot,
    [property: Description("How far it goes below its low level.")] double? Undershoot)
{
    private const double Low = 0.1;

    private const double High = 0.9;

    /// <summary>Periods that differ more than this part are not a repetition.</summary>
    private const double Uneven = 0.02;

    /// <summary>It is no wave when it hardly goes further than its error.</summary>
    private const double TimesTheError = 3;

    /// <param name="curve">A value at every step. With a gap in it nothing can be measured.</param>
    /// <param name="cycle">After how long all signals start again together, in s. Null when they never do.</param>
    /// <param name="error">What can be no more than an error in the calculation, in the unit of the curve.</param>
    internal static WaveMeasurements? Of(double[] seconds, double?[] curve, double? cycle, double error)
    {
        if (seconds.Length < 2 || Array.Exists(curve, value => value is null))
        {
            return null;
        }

        var values = Array.ConvertAll(curve, value => value!.Value);
        var to = seconds[^1];
        var from = cycle is { } period && to - period >= seconds[0] ? to - period : seconds[0];
        var all = new WaveMeasurements(
            from,
            to,
            Short(values.Max() - values.Min()),
            Short(TimeAverage.Of(seconds, k => values[k], from, to)),
            Short(Math.Sqrt(TimeAverage.OfSquare(seconds, k => values[k], from, to))),
            null, null, null, null, null, null, null);
        if (WaveLevels.Of(seconds, values, from) is not { } levels || !(levels.High - levels.Low > TimesTheError * error))
        {
            return all;
        }

        var distance = levels.High - levels.Low;
        var rising = Edges(seconds, values, levels.Low, distance);
        var falling = Edges(seconds, Array.ConvertAll(values, value => -value), -levels.High, distance);
        var last = PeriodOf(rising);

        // The other edge between the last two that go up.
        var down = last is null ? null : falling.FindLast(edge => edge.Middle > rising[^2].Middle && edge.Middle < rising[^1].Middle);
        return all with
        {
            Hertz = last is null ? null : Short(1 / last.Value),
            Period = last is null ? null : Short(last.Value),
            DutyCycle = down is null ? null : Short(100 * (down.Middle - rising[^2].Middle) / last!.Value),
            Rise = rising.Count == 0 ? null : Short(rising[^1].End - rising[^1].Start),
            Fall = falling.Count == 0 ? null : Short(falling[^1].End - falling[^1].Start),
            Overshoot = levels.StaysHigh ? Short(100 * (levels.Highest - levels.High) / distance) : null,
            Undershoot = levels.StaysLow ? Short(100 * (levels.Low - levels.Lowest) / distance) : null,
        };
    }

    private static double Short(double value) => OperatingPointReadings.Short(value);

    /// <summary>Between the last two edges. Null when there is none, or when the one before it was another.</summary>
    private static double? PeriodOf(List<Edge> edges)
    {
        if (edges.Count < 2)
        {
            return null;
        }

        var last = edges[^1].Middle - edges[^2].Middle;
        return edges.Count > 2 && Math.Abs(edges[^2].Middle - edges[^3].Middle - last) > Uneven * last ? null : last;
    }

    /// <summary>Every time that it goes all the way up. What turns back before 90%, or only goes a bit down, is no edge.</summary>
    private static List<Edge> Edges(double[] seconds, double[] values, double low, double distance)
    {
        var (start, middle, end) = (low + (Low * distance), low + (distance / 2), low + (High * distance));
        List<Edge> edges = [];
        (double Start, double? Middle)? going = null;
        var isLow = values[0] <= start;
        for (var k = 1; k < values.Length; k++)
        {
            if (values[k] <= start)
            {
                (isLow, going) = (true, null);
            }

            if (!isLow || values[k] <= start)
            {
                continue;
            }

            going ??= (CrossingOf(start, k), null);
            if (values[k] > middle && going.Value.Middle is null)
            {
                going = (going.Value.Start, CrossingOf(middle, k));
            }

            if (values[k] >= end)
            {
                edges.Add(new(going.Value.Start, going.Value.Middle!.Value, CrossingOf(end, k)));
                (isLow, going) = (false, null);
            }
        }

        return edges;

        // Between two steps it goes in a straight line.
        double CrossingOf(double level, int k) =>
            seconds[k - 1] + ((level - values[k - 1]) / (values[k] - values[k - 1]) * (seconds[k] - seconds[k - 1]));
    }

    private sealed record Edge(double Start, double Middle, double End);
}
