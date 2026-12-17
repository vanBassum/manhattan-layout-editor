using System.Numerics;
using Manhattan.Application.Drawings;

namespace Manhattan.Application.Simulation;

/// <summary>
/// One reading, or the ratio of two, over the frequency. Everything that can be looked at follows from the same complex
/// numbers. A value is null where there is none: without a signal there is no phase.
/// </summary>
/// <param name="Gain">In dB. Null when it is no ratio of two voltages or two currents.</param>
/// <param name="Phase">Above -180° and up to 180°.</param>
/// <param name="UnwrappedPhase">Without jumps, from a first value that is in that range.</param>
/// <param name="GroupDelay">In s: how much the phase falls for a higher frequency.</param>
/// <param name="LargestTurn">Between two frequencies next to each other.</param>
internal sealed record AcResponse(
    double?[]? Gain, double?[] Magnitude, double?[] Phase, double?[] UnwrappedPhase, double?[] GroupDelay, PhaseTurn? LargestTurn)
{
    /// <summary>
    /// As a part of the largest amplitude in the circuit. Below this it is the rounding of the simulator, so a net that has no
    /// signal, such as a supply, gets no phase.
    /// </summary>
    private const double Silence = 1e-15;

    /// <param name="reference">What it is divided by. Null to look at it by itself.</param>
    public static AcResponse Of(AcReadings at, AcReadings beside, string reading, string? reference)
    {
        var (here, next) = (Ratio(at, reading, reference), Ratio(beside, reading, reference));
        var isGain = reference is not null && at.UnitOf(reading) == at.UnitOf(reference);
        var phase = Array.ConvertAll(here, value => value is { } ratio && ratio != Complex.Zero ? DegreesOf(ratio) : (double?)null);
        var (unwrapped, turn) = Unwrap(phase, at);
        return new(
            isGain ? Array.ConvertAll(here, value => value is { } ratio && ratio != Complex.Zero ? 20 * Math.Log10(ratio.Magnitude) : (double?)null) : null,
            Array.ConvertAll(here, value => value?.Magnitude),
            phase,
            unwrapped,
            [
                .. Enumerable.Range(0, at.Count).Select(k => here[k] is { } a && next[k] is { } b && a != Complex.Zero && b != Complex.Zero
                    ? -(b / a).Phase / (2 * Math.PI * (beside.HertzAt(k) - at.HertzAt(k)))
                    : (double?)null),
            ],
            turn);
    }

    /// <returns>Null where one of both has no signal.</returns>
    private static Complex?[] Ratio(AcReadings readings, string reading, string? reference)
    {
        var above = Audible(readings, reading);
        if (reference is null)
        {
            return above;
        }

        return [.. above.Zip(Audible(readings, reference), (a, b) => a / b)];
    }

    private static Complex?[] Audible(AcReadings readings, string name)
    {
        var (values, loudest) = (readings.Of(name), readings.LoudestOf(readings.UnitOf(name)));
        return [.. values.Zip(loudest, (value, most) => value.Magnitude > Silence * most ? value : (Complex?)null)];
    }

    private static double DegreesOf(Complex value)
    {
        var degrees = value.Phase * 180 / Math.PI;
        return degrees <= -180 ? 180 : degrees;
    }

    private static (double?[] Degrees, PhaseTurn? Largest) Unwrap(double?[] phase, AcReadings at)
    {
        var unwrapped = new double?[phase.Length];
        PhaseTurn? largest = null;
        int? before = null;
        for (var k = 0; k < phase.Length; k++)
        {
            if (phase[k] is not { } degrees)
            {
                continue;
            }

            if (before is { } last)
            {
                // The shortest way from the one before.
                var turn = Math.IEEERemainder(degrees - unwrapped[last]!.Value, 360);
                degrees = unwrapped[last]!.Value + turn;
                if (Math.Abs(turn) > Math.Abs(largest?.Degrees ?? 0))
                {
                    largest = new(at.HertzAt(last), at.HertzAt(k), turn);
                }
            }

            unwrapped[k] = degrees;
            before = k;
        }

        return (unwrapped, largest);
    }
}

/// <summary>How much the phase changes from one frequency to another.</summary>
internal sealed record PhaseTurn(double FromHertz, double ToHertz, double Degrees)
{
    /// <summary>From here the phase can just as well have turned further, or the other way.</summary>
    private const double Doubtful = 90;

    public string? Warning => Math.Abs(Degrees) > Doubtful
        ? $"The phase turns {Math.Abs(Degrees):0}° between {Measured.Text(FromHertz, "Hz")} and {Measured.Text(ToHertz, "Hz")}. Use more points to see what happens there."
        : null;
}
