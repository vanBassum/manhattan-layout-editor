using System.ComponentModel;
using Manhattan.Application.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Everything to set the measurement of small signals with, and what it would measure.</summary>
/// <param name="Ac">As the design has it, or a suggestion.</param>
/// <param name="Problem">Why it cannot be done with this design.</param>
/// <param name="Missing">What has to be known or done before anything can be measured.</param>
/// <param name="Inputs">The same as that of a result when measuring again would give that result.</param>
/// <param name="Frequencies">How many there are. Null when there is a problem with them.</param>
/// <param name="Traces">Null when there is only one, or a problem.</param>
/// <param name="Excitations">Every source where the signal can come in.</param>
/// <param name="Channels">As the design has them, or a suggestion.</param>
public sealed record AcSetupView(
    BenchView Bench,
    LimitsView Limits,
    AcData Ac,
    string? Problem,
    IReadOnlyList<CircuitGap> Missing,
    string Inputs,
    int? Frequencies,
    SweepAxisValues? Traces,
    IReadOnlyList<SweepOption> Options,
    IReadOnlyList<ExcitationOption> Excitations,
    IReadOnlyList<AvailableReading> Readings,
    IReadOnlyList<AcChannelData> Channels);

public sealed record ExcitationOption(ExcitationKind Kind, string Subject);

/// <summary>How far a measurement is, in points of all traces together, and at the end what it measured.</summary>
public sealed record AcProgress(int Done, int Total, AcResult? Result);

/// <summary>How a circuit answers small signals around its operating point.</summary>
public sealed record AcResult(
    int Version,
    AcData Ac,
    string Inputs,
    [property: Description("In Hz. Every curve has a value for each.")] IReadOnlyList<double> Frequencies,
    [property: Description("The parameter of the traces. Null when there is only one.")] SweepAxisValues? Traces,
    [property: Description("One for every reading or ratio that a channel looks at.")] IReadOnlyList<AcResponseView> Responses,
    [property: Description("The traces without an answer that can be trusted. They have no curves in any response.")] IReadOnlyList<FailedTrace> Failed,
    [property: Description("What to know about the operating point of a trace: with transistors that are off, the measurement is right and says little.")]
    IReadOnlyList<TraceNote> Notes,
    [property: Description("What the −3 dB points are measured from, as it was asked for. Null when nobody did.")] CutoffReference? Cutoff,
    [property: Description("With the balance where the currents add up the least well. Null when nothing was measured.")] AcMethod? Method);

/// <param name="Trace">Its number, from 0.</param>
public sealed record FailedTrace(int Trace, string Reason);

/// <inheritdoc cref="FailedTrace"/>
public sealed record TraceNote(int Trace, string Text);

/// <param name="AtRest">The balance of the operating points that it is around.</param>
public sealed record AcMethod(string Simulator, Tolerances Tolerances, CurrentBalance AtRest, AcBalance Balance);

public sealed record AcResponseView(
    string Reading,
    string? Reference,
    [property: Description("Of the magnitude. Empty for a ratio of the same units.")] string Unit,
    [property: Description("One for every trace, in order.")] IReadOnlyList<AcCurves> Traces);

/// <summary>A value for every frequency, or null where there is none: something without a signal has no phase.</summary>
public sealed record AcCurves(
    [property: Description("In dB. Null when it is no ratio of the same units. All curves are null for a trace that failed.")] IReadOnlyList<double?>? Gain,
    IReadOnlyList<double?>? Magnitude,
    [property: Description("In degrees, like the unwrapped phase.")] IReadOnlyList<double?>? Phase,
    IReadOnlyList<double?>? UnwrappedPhase,
    [property: Description("In s.")] IReadOnlyList<double?>? GroupDelay,
    [property: Description("Where the gain is 3 dB less than at the reference that was asked for. Null when none was.")] Cutoff? Cutoff,
    [property: Description("Why there is nothing to compare the gain with.")] string? CutoffProblem,
    [property: Description("What can be wrong with the curves, such as too few points.")] IReadOnlyList<string> Warnings)
{
    internal static AcCurves None { get; } = new(null, null, null, null, null, null, null, []);
}
