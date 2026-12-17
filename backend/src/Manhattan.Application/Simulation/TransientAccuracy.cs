using System.ComponentModel;

namespace Manhattan.Application.Simulation;

/// <summary>
/// About how large the error of a curve is: the largest difference with the same curve, calculated once more with half the
/// steps and stricter. It is an indication and no guarantee, as both can be wrong in the same way.
/// </summary>
public sealed record TransientAccuracy(
    [property: Description("The largest difference anywhere, in the unit of the reading.")] double Within,
    [property: Description("Where that is, in s.")] double Seconds,
    [property: Description("Whether it is more than 1% of what the curve goes up and down. Then a smaller max step is needed.")] bool IsPoor)
{
    /// <summary>Of how far the curve goes.</summary>
    private const double PoorPart = 0.01;

    /// <summary>What to ask the simulator for to compare with.</summary>
    /// <param name="only">The nets and the elements that are looked at.</param>
    internal static TransientRequest Stricter(TransientRequest request, IReadOnlySet<string> only) => request with
    {
        MaxStep = request.MaxStep / 2,
        Tolerances = request.Tolerances with { Relative = request.Tolerances.Relative / 10 },
        Only = only,
    };

    /// <param name="least">What is never a poor answer: what the simulator is not even asked for.</param>
    /// <returns>Null when there is no value to compare.</returns>
    internal static TransientAccuracy? Of(double[] seconds, double?[] curve, double[] stricterSeconds, double?[] stricter, double least)
    {
        var (within, at, lowest, highest) = (-1.0, 0.0, double.PositiveInfinity, double.NegativeInfinity);
        var next = 0;
        for (var k = 0; k < seconds.Length; k++)
        {
            while (next < stricterSeconds.Length - 1 && stricterSeconds[next] < seconds[k])
            {
                next++;
            }

            if (curve[k] is not { } value)
            {
                continue;
            }

            (lowest, highest) = (Math.Min(lowest, value), Math.Max(highest, value));
            if (Between(next, seconds[k]) is { } other && Math.Abs(value - other) > within)
            {
                (within, at) = (Math.Abs(value - other), seconds[k]);
            }
        }

        return within < 0 ? null : new(OperatingPointReadings.Short(within), at, within > Math.Max(least, PoorPart * (highest - lowest)));

        double? Between(int k, double time)
        {
            if (k == 0 || stricterSeconds[k] <= time)
            {
                return stricter[k];
            }

            var part = (time - stricterSeconds[k - 1]) / (stricterSeconds[k] - stricterSeconds[k - 1]);
            return stricter[k - 1] + (part * (stricter[k] - stricter[k - 1]));
        }
    }
}
