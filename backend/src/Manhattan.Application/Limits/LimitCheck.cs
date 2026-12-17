using System.ComponentModel;
using Manhattan.Domain.Limits;

namespace Manhattan.Application.Limits;

/// <summary>One limit of a part, next to what the part really has.</summary>
public sealed record LimitCheck(
    string Part,
    LimitKind Kind,
    string Unit,
    [property: Description("The reading that it is about, such as \"P(Q5)\". Null when there is none.")] string? Reading,
    [property: Description("Never below 0. For a trimmer the power is what its whole track would have with the current of its most loaded half.")]
    double Actual,
    [property: Description("The most that is allowed at the temperature of the bench, which is taken as that of the air.")] double Allowed,
    [property: Description("The actual value as a part of what is allowed: above 1 is too much. Null when nothing is allowed.")] double? Share,
    [property: Description("unknown: it cannot be said, for the reason. That is not the same as within.")] LimitOutcome Outcome,
    string? Reason);

/// <summary>How the parts of a circuit stand against what they can take.</summary>
/// <remarks>It says nothing about whether the measurement is right, and a measurement is as valid with something exceeded.</remarks>
public sealed record LimitSummary(
    [property: Description("The parts that get too much. It does not stop anything: the simulator goes on as if they can take it.")]
    IReadOnlyList<LimitCheck> Exceeded,
    [property: Description("The limits that are known, and of which it still cannot be said.")] IReadOnlyList<LimitCheck> Unknown,
    LimitCoverage Coverage);

/// <summary>For how much of a circuit anything can be said about limits.</summary>
public sealed record LimitCoverage(
    [property: Description("How many parts have limits. Of the others nothing is checked; get_limits says which.")] int PartsWithLimits,
    [property: Description("How many parts can have limits.")] int Parts,
    [property: Description("What is wrong or in doubt about the limits of parts.")] IReadOnlyList<string> Warnings);
