using System.Numerics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Spectra;

/// <summary>How much there is of every frequency in a stretch of a curve.</summary>
/// <param name="Direct">The average, which is not in the rest.</param>
/// <param name="Spacing">From one frequency to the next, in Hz.</param>
/// <param name="Rms">Of every frequency, from 0 up. Of a sine it is its amplitude over √2.</param>
/// <param name="Beyond">The RMS of everything above the highest frequency.</param>
internal sealed record Spectrum(double Direct, double Spacing, double[] Rms, double Beyond)
{
    /// <summary>More change nothing: what is between two steps is a straight line.</summary>
    private const int SamplesPerStep = 8;

    private const int LeastSamples = 1 << 16;

    private const int MostSamples = 1 << 20;

    private static readonly double Root = Math.Sqrt(2);

    /// <param name="seconds">When each step is.</param>
    /// <param name="values">At every step.</param>
    /// <param name="upTo">The highest frequency to give, in Hz.</param>
    public static Spectrum Of(double[] seconds, double[] values, double from, double to, double upTo, SpectrumWindow window)
    {
        var steps = seconds.Count(time => time >= from && time <= to);
        var count = (int)Math.Clamp(BitOperations.RoundUpToPowerOf2((uint)(SamplesPerStep * steps)), LeastSamples, MostSamples);
        var samples = SampledWindow.Of(seconds, values, from, to, count);
        var (direct, weights) = (samples.Average(), 0.0);
        var parts = new Complex[count];
        for (var k = 0; k < count; k++)
        {
            var weight = WindowFunction.At(window, (double)k / count);
            weights += weight;
            parts[k] = weight * (samples[k] - direct);
        }

        Fourier.Transform(parts);
        var spacing = 1 / (to - from);
        var rms = new double[Math.Min((int)((upTo / spacing) + 1e-6), (count / 2) - 1) + 1];
        for (var k = 1; k < rms.Length; k++)
        {
            // An average over a sample takes a little off a fast frequency, and it is known how much.
            var turn = Math.PI * k / count;
            rms[k] = Root * parts[k].Magnitude / weights / (Math.Sin(turn) / turn);
        }

        return new(direct, spacing, rms, BeyondOf(seconds, values, direct, from, to, window, rms));
    }

    /// <summary>It is found from the curve itself, as samples do not see the fastest changes.</summary>
    private static double BeyondOf(double[] seconds, double[] values, double direct, double from, double to, SpectrumWindow window, double[] rms)
    {
        var (all, weights) = (0.0, 0.0);
        for (var k = 1; k < seconds.Length; k++)
        {
            var (start, end) = (Math.Max(from, seconds[k - 1]), Math.Min(to, seconds[k]));
            if (start >= end)
            {
                continue;
            }

            var (slope, width) = ((values[k] - values[k - 1]) / (seconds[k] - seconds[k - 1]), end - start);
            var (a, b) = (At(start), At(end));
            var weight = WindowFunction.At(window, (((start + end) / 2) - from) / (to - from));
            all += width * weight * weight * ((a * a) + (a * b) + (b * b)) / 3;
            weights += width * weight * weight;

            double At(double time) => values[k - 1] + (slope * (time - seconds[k - 1])) - direct;
        }

        return weights > 0 ? Math.Sqrt(Math.Max(0, (all / weights) - (rms.Sum(value => value * value) / WindowFunction.SpreadOf(window)))) : 0;
    }
}
