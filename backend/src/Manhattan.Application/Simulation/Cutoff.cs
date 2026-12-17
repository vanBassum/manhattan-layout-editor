using System.ComponentModel;
using System.Globalization;
using Manhattan.Application.Drawings;

namespace Manhattan.Application.Simulation;

/// <summary>What the gain is compared with to find where it is 3 dB less.</summary>
public sealed record CutoffReference
{
    [Description("The frequency in Hz at which the gain is the reference. Null: the highest gain.")]
    public double? Hertz { get; init; }
}

/// <summary>Where half of the power is left: the gain is 1/√2 of what it is at a reference.</summary>
/// <param name="Gain">At the reference, in dB.</param>
/// <param name="Hertz">Of the reference.</param>
/// <param name="Level">The gain at the points, in dB.</param>
/// <param name="Points">Every frequency at which the gain goes through it, up or down.</param>
/// <param name="Notes">Why there is none on a side of the reference.</param>
public sealed record Cutoff(double Gain, double Hertz, double Level, IReadOnlyList<double> Points, IReadOnlyList<string> Notes)
{
    private static readonly double HalfPower = 20 * Math.Log10(Math.Sqrt(2));

    /// <returns>Null, with the reason, when there is nothing to compare with.</returns>
    internal static (Cutoff? Cutoff, string? Problem) Of(IReadOnlyList<double> hertz, IReadOnlyList<double?> gain, CutoffReference reference)
    {
        var known = hertz.Zip(gain).Where(point => point.Second is not null).Select(point => (Hertz: point.First, Gain: point.Second!.Value)).ToList();
        if (known.Count == 0)
        {
            return (null, "There is no gain to find a −3 dB point of.");
        }

        var top = known.MaxBy(point => point.Gain);
        if (reference.Hertz is { } at)
        {
            if (!(at >= known[0].Hertz && at <= known[^1].Hertz))
            {
                return (null, $"The gain at {Measured.Text(at, "Hz")} was not measured, so there is nothing to find a −3 dB point with.");
            }

            var after = Math.Max(1, known.FindIndex(point => point.Hertz >= at));
            top = known.Count == 1 ? known[0] : (at, GainAt(known[after - 1], known[after], at));
        }

        var level = top.Gain - HalfPower;
        var points = known.Zip(known.Skip(1))
            .Where(pair => pair.First.Gain >= level != pair.Second.Gain >= level)
            .Select(pair => HertzAt(pair.First, pair.Second, level)).ToList();
        string?[] notes =
        [
            points.Exists(point => point < top.Hertz) ? null : NoteOn("below", known[0], top),
            points.Exists(point => point > top.Hertz) ? null : NoteOn("above", known[^1], top),
        ];
        return (new(top.Gain, top.Hertz, level, points, [.. notes.OfType<string>()]), null);
    }

    private static string NoteOn(string side, (double Hertz, double Gain) end, (double Hertz, double Gain) top)
    {
        var less = top.Gain - end.Gain;
        return string.Create(
            CultureInfo.InvariantCulture,
            $"No −3 dB point {side} {Measured.Text(top.Hertz, "Hz")}: at {Measured.Text(end.Hertz, "Hz")} the gain is {(less >= 0 ? "only " : "")}{Math.Abs(less):0.##} dB {(less >= 0 ? "lower" : "higher")}.");
    }

    /// <summary>On a straight line between two points, in dB over the logarithm of the frequency.</summary>
    private static double GainAt((double Hertz, double Gain) a, (double Hertz, double Gain) b, double hertz) =>
        a.Gain + ((b.Gain - a.Gain) * Math.Log(hertz / a.Hertz) / Math.Log(b.Hertz / a.Hertz));

    private static double HertzAt((double Hertz, double Gain) a, (double Hertz, double Gain) b, double gain) =>
        a.Hertz * Math.Pow(b.Hertz / a.Hertz, (gain - a.Gain) / (b.Gain - a.Gain));
}
