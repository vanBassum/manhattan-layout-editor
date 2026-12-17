using System.ComponentModel;
using System.Text.Json.Serialization;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A signal, in V or A and s. Where something changes there is always the time that it takes: an edge of no time is refused.</summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(SineData), "sine")]
[JsonDerivedType(typeof(PulseData), "pulse")]
[JsonDerivedType(typeof(SquareData), "square")]
[JsonDerivedType(typeof(TriangleData), "triangle")]
[JsonDerivedType(typeof(StepData), "step")]
public abstract record WaveformData
{
    [Description("How long it stays at its first level, in s.")]
    public double Delay { get; init; }

    internal abstract Waveform ToWaveform();

    internal static WaveformData Of(Waveform waveform) => waveform switch
    {
        SineWave sine => new SineData
        {
            Offset = sine.Offset,
            Amplitude = sine.Amplitude,
            Hertz = sine.Hertz,
            Phase = sine.Phase,
            Delay = sine.Delay,
        },
        PulseWave pulse => new PulseData
        {
            Low = pulse.Low,
            High = pulse.High,
            Rise = pulse.Rise,
            Fall = pulse.Fall,
            Width = pulse.Width,
            Period = pulse.Period,
            Delay = pulse.Delay,
        },
        SquareWave square => new SquareData
        {
            Low = square.Low,
            High = square.High,
            Hertz = square.Hertz,
            Rise = square.Rise,
            Fall = square.Fall,
            DutyCycle = square.DutyCycle,
            Delay = square.Delay,
        },
        TriangleWave triangle => new TriangleData
        {
            Low = triangle.Low,
            High = triangle.High,
            Hertz = triangle.Hertz,
            Symmetry = triangle.Symmetry,
            Delay = triangle.Delay,
        },
        StepWave step => new StepData { From = step.From, To = step.To, Rise = step.Rise, Delay = step.Delay },
        _ => throw new ArgumentOutOfRangeException(nameof(waveform), $"There is no data for {waveform}."),
    };
}

public sealed record SineData : WaveformData
{
    public required double Offset { get; init; }

    [Description("From the middle to the top.")]
    public required double Amplitude { get; init; }

    public required double Hertz { get; init; }

    [Description("How far it is in its period when the delay is over, in degrees.")]
    public double Phase { get; init; }

    internal override Waveform ToWaveform() => new SineWave(Offset, Amplitude, Hertz, Phase, Delay);
}

[Description("From low to high and back, again and again.")]
public sealed record PulseData : WaveformData
{
    public required double Low { get; init; }

    public required double High { get; init; }

    public required double Rise { get; init; }

    public required double Fall { get; init; }

    [Description("How long it is high, without its edges.")]
    public required double Width { get; init; }

    public required double Period { get; init; }

    internal override Waveform ToWaveform() => new PulseWave(Low, High, Rise, Fall, Width, Period, Delay);
}

public sealed record SquareData : WaveformData
{
    public required double Low { get; init; }

    public required double High { get; init; }

    public required double Hertz { get; init; }

    public required double Rise { get; init; }

    public required double Fall { get; init; }

    [Description("The part of a period that it is above the middle, in percent.")]
    public double DutyCycle { get; init; } = 50;

    internal override Waveform ToWaveform() => new SquareWave(Low, High, Hertz, Rise, Fall, DutyCycle, Delay);
}

public sealed record TriangleData : WaveformData
{
    public required double Low { get; init; }

    public required double High { get; init; }

    public required double Hertz { get; init; }

    [Description("The part of a period that it goes up, in percent. Close to 0 or 100 it is a sawtooth.")]
    public double Symmetry { get; init; } = 50;

    internal override Waveform ToWaveform() => new TriangleWave(Low, High, Hertz, Symmetry, Delay);
}

[Description("From one level to another, once.")]
public sealed record StepData : WaveformData
{
    public required double From { get; init; }

    public required double To { get; init; }

    public required double Rise { get; init; }

    internal override Waveform ToWaveform() => new StepWave(From, To, Rise, Delay);
}
