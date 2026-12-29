using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What to measure as long as nobody set it. A signal is never suggested as a choice: it only fills in the fields.</summary>
internal static class TransientSuggestion
{
    private const double Hertz = 1000;

    /// <summary>Of a period.</summary>
    private const double Edge = 0.001;

    /// <summary>More curves at once are not easy to read.</summary>
    private const int MostSignals = 3;

    private static readonly TransientSetup Nothing = new(Signals: []);

    public static TransientSetup SetupOf(Design design) => design.Bench.Transient ?? Nothing;

    /// <summary>The channels of the design, or else the signals and the last labelled net that has no supply.</summary>
    public static IReadOnlyList<Channel> ChannelsOf(Design design, TransientSetup setup, IReadOnlyList<AvailableReading> readings)
    {
        if (design.Bench.TransientChannels is { } channels)
        {
            return channels;
        }

        var labels = design.Wiring.Labels.Select(label => label.Name).ToHashSet();
        var output = readings.LastOrDefault(reading => reading.Group == ReadingGroup.Nets
            && labels.Contains(reading.Name) && !design.Bench.IsDriven(reading.Name));
        return
        [
            .. setup.Signals.Where(signal => signal.Waveform is not null).Take(MostSignals)
                .Select(signal => new Channel(ReadingOf(design, signal))),
            .. output is null ? [] : new[] { new Channel(output.Name) },
        ];
    }

    private static string ReadingOf(Design design, Signal signal) =>
        !design.Bench.Supplies.ContainsKey(signal.Subject) ? $"I({signal.Subject})"
        : signal.Kind == ExcitationKind.Voltage ? $"{signal.Subject}.Voltage"
        : $"{signal.Subject}.Current";

    /// <summary>Every supply and current source, with a signal of each type to start from.</summary>
    public static IReadOnlyList<SignalOption> OptionsOf(Design design, TransientSetup setup)
    {
        var supplies = design.Bench.InNumbers.Supplies;
        return
        [
            .. Excitation.ChoicesIn(design).Select(choice =>
            {
                var rest = supplies.TryGetValue(choice.Subject, out var supply)
                    ? supply.Value
                    : Quantity.Parse(design.Parts[choice.Subject].Value, "A") ?? 0;
                var now = setup.Signals.FirstOrDefault(signal => (signal.Kind, signal.Subject) == choice)?.Waveform;
                return new SignalOption(choice.Kind, choice.Subject, rest, [.. WavesLike(now, rest, choice.Kind).Select(WaveformData.Of)]);
            }),
        ];
    }

    /// <summary>One of each type, with the levels and the times of what there is now.</summary>
    /// <param name="now">Null when there is no signal yet.</param>
    internal static IReadOnlyList<Waveform> WavesLike(Waveform? now, double rest, ExcitationKind kind)
    {
        var (low, high) = now switch
        {
            SineWave sine => (sine.Offset - sine.Amplitude, sine.Offset + sine.Amplitude),
            EdgedWave { Shape: var shape } => (shape.From, shape.To),
            _ when kind == ExcitationKind.Voltage => (rest - 1, rest + 1),
            _ => (0, rest == 0 ? 0.001 : 2 * rest),
        };
        var period = now?.Cycle ?? Math.Max(1 / Hertz, 10 * (now?.ShortestEdge ?? 0));
        var (hertz, delay) = (Short(1 / period), now?.Delay ?? 0);
        var (rise, fall) = now switch
        {
            PulseWave or SquareWave when ((EdgedWave)now).Shape is var shape => (shape.Rise, shape.Fall),
            _ => (now?.ShortestEdge ?? (Edge * period), now?.ShortestEdge ?? (Edge * period)),
        };
        (rise, fall) = (Short(Math.Min(rise, period / 4)), Short(Math.Min(fall, period / 4)));
        Waveform[] waves =
        [
            new SineWave(Short((low + high) / 2), low == high ? 1 : Short(Math.Abs(high - low) / 2), hertz, 0, delay),
            new PulseWave(low, high, rise, fall, Short((period / 2) - ((rise + fall) / 2)), Short(period), delay),
            new SquareWave(low, high, hertz, rise, fall, 50, delay),
            new TriangleWave(low, high, hertz, 50, delay),
            new StepWave(low, high, rise, delay),
        ];
        return [.. waves.Select(wave => wave.GetType() == now?.GetType() ? now : wave)];
    }

    /// <summary>Without what calculating adds to a number that people read.</summary>
    private static double Short(double value) => OperatingPointReadings.Short(value);
}
