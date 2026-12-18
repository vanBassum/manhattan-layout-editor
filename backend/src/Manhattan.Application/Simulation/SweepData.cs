using System.ComponentModel;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

[Description("Does an analysis again and again while a parameter changes. It never changes the design.")]
public sealed record SweepData
{
    [Description("The parameter along the horizontal axis.")]
    public required SweepAxisData X { get; init; }

    [Description("A second parameter: everything is measured for each of its values. Null for none.")]
    public SweepAxisData? Traces { get; init; }

    [Description("Whether the viewer shows the sweep. When it is off it only remembers how it was set.")]
    public bool IsEnabled { get; init; } = true;

    internal Sweep ToSweep() =>
        new(X.ToAxis(), Traces?.ToAxis(), IsEnabled);

    internal static SweepData Of(Sweep sweep) => new()
    {
        X = SweepAxisData.Of(sweep.X),
        Traces = sweep.Traces is null ? null : SweepAxisData.Of(sweep.Traces),
        IsEnabled = sweep.IsEnabled,
    };
}

public sealed record SweepAxisData
{
    [Description("voltage: the source on a net. supply: the sources on two nets, the value on subject and minus the value on opposite. "
        + "current: a current source, in A. resistance: a resistor, in Ω. trimmer: its position in %. temperature: of all parts, in °C. "
        + "capacitance: in F, not at rest. Only over the time: inductance, in H, and of the signal on subject signalVoltage or signalCurrent: its amplitude, half of "
        + "what it goes up and down, or the size of a step; signalFrequency, in Hz; signalEdge, signalWidth and signalDelay, in s.")]
    public required SweepKind Kind { get; init; }

    [Description("The net or the part, such as \"V+\" or \"RV1\". Null for the temperature.")]
    public string? Subject { get; init; }

    [Description("The other net of a supply, such as \"V-\".")]
    public string? Opposite { get; init; }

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

    internal SweepAxis ToAxis() => new(new(Kind, Subject, Opposite), From, To, Step, Points, IsLogarithmic, Values);

    internal static SweepAxisData Of(SweepAxis axis) => new()
    {
        Kind = axis.Parameter.Kind,
        Subject = axis.Parameter.Subject,
        Opposite = axis.Parameter.Opposite,
        From = axis.From,
        To = axis.To,
        Step = axis.Step,
        Points = axis.Points,
        IsLogarithmic = axis.IsLogarithmic,
        Values = axis.Listed,
    };
}
