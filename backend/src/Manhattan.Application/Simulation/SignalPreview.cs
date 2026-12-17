using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>The course of a signal, made with the formula that the measurement is held against.</summary>
/// <param name="Seconds">Not equally far apart: every corner has its own.</param>
/// <param name="ShortestEdge">In s. Null when it has no edge.</param>
public sealed record SignalPreview(IReadOnlyList<double> Seconds, IReadOnlyList<double> Values, double? ShortestEdge)
{
    private const int Points = 200;

    /// <summary>More cannot be told apart in a small picture.</summary>
    private const int Cycles = 3;

    /// <param name="rest">The direct value of the source.</param>
    /// <param name="stop">Null when nobody knows yet.</param>
    internal static SignalPreview? Of(Signal signal, double rest, StartPoint start, double? stop)
    {
        if (signal.Waveform is not { } wave)
        {
            return null;
        }

        var enough = wave.Delay + (wave.Cycle is { } cycle ? Cycles * cycle : Math.Max(wave.Delay, 10 * wave.StartEdge));
        var end = Math.Min(stop ?? enough, enough);
        List<double> seconds =
        [
            .. Enumerable.Range(0, Points + 1).Select(point => end * point / Points)
                .Concat(CornersOf(wave)).Append(start == StartPoint.Rest ? wave.StartEdge : 0)
                .Where(time => time <= end).Distinct().Order(),
        ];
        return new(seconds, [.. seconds.Select(time => OperatingPointReadings.Short(signal.ValueAt(time, rest, start)))], wave.ShortestEdge);
    }

    private static IEnumerable<double> CornersOf(Waveform wave) => wave is EdgedWave { Shape: var shape }
        ? from cycle in Enumerable.Range(0, double.IsFinite(shape.Period) ? Cycles : 1)
          from corner in new[] { 0, shape.Rise, shape.Rise + shape.Width, shape.Rise + shape.Width + shape.Fall }
          where double.IsFinite(corner)
          select shape.Delay + (cycle == 0 ? 0 : cycle * shape.Period) + corner
        : [wave.Delay];
}
