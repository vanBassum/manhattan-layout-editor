using System.ComponentModel;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

[Description("What changes in a sweep. It is not kept: it is of one measurement.")]
public sealed record SweepData
{
    [Description("The parameter along the horizontal axis. Null: the sweeper on the bench goes through its range.")]
    public SweepAxisData? X { get; init; }

    [Description("A second parameter: everything is measured for each of its values. Null for none.")]
    public SweepAxisData? Traces { get; init; }

    internal Sweep ToSweep(Design design) => new(
        X?.ToAxis()
            ?? Sweep.Of(design.Bench)?.X
            ?? throw new DomainException("There is no sweeper on the bench. Say what to sweep, or put one there with set_sweeper."),
        Traces?.ToAxis());

    internal static SweepData Of(Sweep sweep) => new()
    {
        X = SweepAxisData.Of(sweep.X),
        Traces = sweep.Traces is null ? null : SweepAxisData.Of(sweep.Traces),
    };
}

public sealed record SweepAxisData
{
    [Description("voltage: what a voltage supply is set to. current: the same of a current supply or a current source in the schematic, in A. "
        + "sweeper: the value of a sweeper, with all that follows from it. resistance: a resistor, in Ω. trimmer: its position in %. temperature: of all parts, in °C. "
        + "capacitance: in F, not at rest. Only over the time: inductance, in H, and of the signal on subject signalVoltage or signalCurrent: its amplitude, half of "
        + "what it goes up and down, or the size of a step; signalFrequency, in Hz; signalEdge, signalWidth and signalDelay, in s.")]
    public required SweepKind Kind { get; init; }

    [Description("The instrument or the part, such as \"V1\" or \"RV1\". Null for the temperature.")]
    public string? Subject { get; init; }

    public required decimal From { get; init; }

    public required decimal To { get; init; }

    [Description("How far two values are apart, when Points is not set. Kept when Points is, to go back to.")]
    public required decimal Step { get; init; }

    [Description("How many values there are, From and To included: 0 to 100 in 3 points is 0, 50 and 100. Leave it out to go by Step.")]
    public int? Points { get; init; }

    [Description("With Points: each value is the same factor larger than the one before, such as 1, 10 and 100 from 1 to 100 in 3 points. From is then above 0. "
        + "It has nothing to do with how a graph is drawn.")]
    public bool IsLogarithmic { get; init; }

    [Description("The values themselves, such as -40, 25 and 125. From, To, Step and Points are then kept to go back to. Leave it out to go from From to To.")]
    public IReadOnlyList<decimal>? Values { get; init; }

    internal SweepAxis ToAxis() => new(new(Kind, Subject), From, To, Step, Points, IsLogarithmic, Values);

    internal static SweepAxisData Of(SweepAxis axis) => new()
    {
        Kind = axis.Parameter.Kind,
        Subject = axis.Parameter.Subject,
        From = axis.From,
        To = axis.To,
        Step = axis.Step,
        Points = axis.Points,
        IsLogarithmic = axis.IsLogarithmic,
        Values = axis.Listed,
    };
}
