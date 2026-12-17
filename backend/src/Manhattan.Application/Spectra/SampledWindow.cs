namespace Manhattan.Application.Spectra;

/// <summary>A stretch of a curve as samples at equal distances, which the steps of a simulator are not at.</summary>
internal static class SampledWindow
{
    /// <summary>
    /// Every sample is the average of the curve around it. So what goes faster than the samples is damped before it can look
    /// like something slower, also at the edge of a pulse.
    /// </summary>
    /// <param name="seconds">When each step is.</param>
    /// <param name="values">At every step. In between it goes in a straight line.</param>
    public static double[] Of(double[] seconds, double[] values, double from, double to, int count)
    {
        var (samples, width, last) = (new double[count], (to - from) / count, seconds.Length - 2);
        var step = Array.BinarySearch(seconds, from);
        step = Math.Clamp(step < 0 ? ~step - 1 : step, 0, last);
        for (var k = 0; k < count; k++)
        {
            var (at, end, area) = (from + (k * width), k == count - 1 ? to : from + ((k + 1) * width), 0.0);
            while (at < end)
            {
                while (step < last && seconds[step + 1] <= at)
                {
                    step++;
                }

                var next = step < last ? Math.Min(end, seconds[step + 1]) : end;
                var slope = (values[step + 1] - values[step]) / (seconds[step + 1] - seconds[step]);
                area += (next - at) * (values[step] + (slope * (((at + next) / 2) - seconds[step])));
                at = next;
            }

            samples[k] = area / width;
        }

        return samples;
    }
}
