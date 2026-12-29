using System.ComponentModel;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

[Description("How a circuit is measured over the time: the signals that come in, and how long and how closely it is followed. It never changes the design. "
    + "At t = 0 the circuit is at rest, with every supply at its direct voltage or current.")]
public sealed record TransientData
{
    [Description("At most one for a supply, and for as many supplies as are needed at the same time. A supply without one keeps its direct value.")]
    public required IReadOnlyList<SignalData> Signals { get; init; }

    [Description("From where the result is given, in s. It is always calculated from 0, so use it to leave out how the circuit settles.")]
    public double Start { get; init; }

    [Description("In s. Null for three periods of every signal; it has to be given when no signal repeats.")]
    public double? Stop { get; init; }

    [Description("The longest step, in s. The simulator takes smaller ones where it has to. Null for one that fits the signals.")]
    public double? MaxStep { get; init; }

    [Description("rest: every supply is at its direct value before t = 0, and then goes to the first level of its signal in the time of an edge. "
        + "firstLevel: as if every signal was at its first level forever, so that a coupling capacitor is already charged.")]
    public StartPoint StartFrom { get; init; } = StartPoint.Rest;

    [Description("trapezoidal: the most accurate. gear: less accurate, for when the result has an oscillation at every step that the circuit does not have.")]
    public IntegrationMethod Method { get; init; } = IntegrationMethod.Trapezoidal;

    [Description("Whether all of it is calculated once more with half the steps, to tell about how large the error is. Leave it on unless it takes too long.")]
    public bool IsVerified { get; init; } = true;

    [Description("A parameter: everything is measured for each of its values. Null for none.")]
    public SweepAxisData? Traces { get; init; }

    [Description("Whether the traces are measured. When it is off they only remember how they were set.")]
    public bool HasTraces { get; init; } = true;

    internal TransientSetup ToSetup() =>
        new([.. Signals.Select(signal => signal.ToSignal())], Start, Stop, MaxStep, StartFrom, Method, IsVerified, Traces?.ToAxis(), HasTraces);

    internal static TransientData Of(TransientSetup setup) => new()
    {
        Signals = [.. setup.Signals.Select(SignalData.Of)],
        Start = setup.Start,
        Stop = setup.Stop,
        MaxStep = setup.MaxStep,
        StartFrom = setup.From,
        Method = setup.Method,
        IsVerified = setup.IsVerified,
        Traces = setup.Traces is { } traces ? SweepAxisData.Of(traces) : null,
        HasTraces = setup.HasTraces,
    };
}

[Description("What one source does from t = 0.")]
public sealed record SignalData
{
    [Description("voltage: the source on a net. current: a current source in the schematic.")]
    public required ExcitationKind Kind { get; init; }

    [Description("The net or the part, such as \"VIN\".")]
    public required string Subject { get; init; }

    [Description("In absolute values. Null when the source keeps its direct voltage or current.")]
    public WaveformData? Waveform { get; init; }

    internal Signal ToSignal() => new(Kind, Subject, Waveform?.ToWaveform());

    internal static SignalData Of(Signal signal) =>
        new() { Kind = signal.Kind, Subject = signal.Subject, Waveform = signal.Waveform is { } wave ? WaveformData.Of(wave) : null };
}
