using System.ComponentModel;
using Manhattan.Application.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Everything to set a measurement over the time with, and what it would measure.</summary>
/// <param name="Transient">As the design has it, or without any signal.</param>
/// <param name="Problem">Why it cannot be done with this design.</param>
/// <param name="Missing">What has to be known or done before anything can be measured.</param>
/// <param name="Inputs">The same as that of a result when measuring again would give that result.</param>
/// <param name="Time">With what is automatic filled in. Null as long as nothing says how long to measure, and when there is a problem with it.</param>
/// <param name="Traces">Null when there is only one, or a problem.</param>
/// <param name="Sources">Every source that can have a signal.</param>
/// <param name="Previews">What every signal looks like, in the order of the signals. Null for a source that keeps its direct value.</param>
/// <param name="Channels">As the design has them, or a suggestion.</param>
public sealed record TransientSetupView(
    BenchView Bench,
    LimitsView Limits,
    TransientData Transient,
    string? Problem,
    IReadOnlyList<CircuitGap> Missing,
    string Inputs,
    TransientTime? Time,
    SweepAxisValues? Traces,
    IReadOnlyList<SweepOption> Options,
    IReadOnlyList<SignalOption> Sources,
    IReadOnlyList<SignalPreview?> Previews,
    IReadOnlyList<AvailableReading> Readings,
    IReadOnlyList<ChannelData> Channels,
    SpectrumSetupView Spectrum);

/// <param name="Rest">Its direct voltage or current.</param>
/// <param name="Waveforms">One of every type to start from, as close as possible to the signal that it has now.</param>
public sealed record SignalOption(ExcitationKind Kind, string Subject, double Rest, IReadOnlyList<WaveformData> Waveforms);

/// <summary>How far a measurement is, in steps of all traces together, and at the end what it measured.</summary>
/// <param name="Total">As far as it can be known: the simulator can take more.</param>
public sealed record TransientProgress(int Done, int Total, TransientResult? Result);

/// <summary>What a circuit does over the time. Every point is a step that the simulator really took: nothing is in between.</summary>
public sealed record TransientResult(
    int Version,
    TransientData Transient,
    string Inputs,
    [property: Description("What was measured, in s. The steps are never longer than maxStep.")] TransientTime Time,
    [property: Description("The parameter of the traces. Null when there is only one.")] SweepAxisValues? Traces,
    [property: Description("What the curves of every trace are of, in order.")] IReadOnlyList<TransientChannel> Readings,
    [property: Description("One for every value of the parameter, in order.")] IReadOnlyList<TransientTrace> Curves,
    [property: Description("The traces without an answer that can be trusted. They have no points.")] IReadOnlyList<FailedTrace> Failed,
    [property: Description("With the balance of the step where the currents add up the least well. Null when nothing was measured.")] TransientMethod? Method,
    [property: Description("How the parts stand against what they can take, over all of the time from start to stop. Null when only a part was asked for.")]
    TransientLimits? Limits,
    [property: Description("Null when nobody asked for it.")] SpectrumResult? Spectrum = null);

public sealed record TransientChannel(string Reading, string Unit);

public sealed record TransientMethod(string Simulator, Tolerances Tolerances, TransientBalance Balance);

/// <summary>One trace. It has its own steps, as the simulator takes small ones only where something happens.</summary>
/// <param name="Steps">How many there were in the time that was asked for.</param>
public sealed record TransientTrace(
    int Steps,
    [property: Description("Whether some steps were left out, because there are too many. The highest and the lowest of every stretch are always there.")] bool IsSummary,
    [property: Description("When every step is, in s.")] IReadOnlyList<double> Seconds,
    [property: Description("One for every reading, in order. Empty for a trace that failed.")] IReadOnlyList<TransientCurve> Curves,
    [property: Description("Why nothing is known about the error, although that was asked for. Null when it is known, or when checking is off.")] string? NotVerified)
{
    internal static TransientTrace None { get; } = new(0, false, [], [], null);
}

/// <param name="Values">At every step. Null where there is none, such as the current gain of a transistor without current.</param>
public sealed record TransientCurve(
    IReadOnlyList<double?> Values,
    [property: Description("The lowest of all steps, also of those that were left out.")] TransientExtreme? Min,
    TransientExtreme? Max,
    [property: Description("About how large the error is: an indication, and no guarantee. Null when it was not checked.")] TransientAccuracy? Accuracy,
    [property: Description("What an oscilloscope would measure of it. Null when it has no value all of the time.")] WaveMeasurements? Measurements,
    [property: Description("What can be wrong with the curve.")] IReadOnlyList<string> Warnings);

public sealed record TransientExtreme(double Value, double Seconds);

/// <summary>A part of a result to see every step of.</summary>
/// <param name="From">In s.</param>
/// <param name="To">In s.</param>
/// <param name="Inputs">Those of the result. When they are others now, it would be part of another one.</param>
/// <param name="IsComplete">Whether every step has to be there, however many: to keep them in a file. Too many to look at give a summary otherwise.</param>
public sealed record TransientWindow(double From, double To, string Inputs, bool IsComplete = false);
