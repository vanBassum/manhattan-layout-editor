using System.ComponentModel;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

[Description("Measures the circuit again and again while a parameter changes. It never changes the design.")]
public sealed record SweepData
{
    [Description("The parameter along the horizontal axis.")]
    public required SweepAxisData X { get; init; }

    [Description("A second parameter: everything is measured for each of its values. Null for none.")]
    public SweepAxisData? Traces { get; init; }

    [Description("What to look at: at most 8 readings.")]
    public IReadOnlyList<SweepChannelData> Channels { get; init; } = [];

    internal Sweep ToSweep() =>
        new(X.ToAxis(), Traces?.ToAxis(), [.. Channels.Select(channel => new SweepChannel(channel.Reading, channel.IsAbsolute))]);

    internal static SweepData Of(Sweep sweep) => new()
    {
        X = SweepAxisData.Of(sweep.X),
        Traces = sweep.Traces is null ? null : SweepAxisData.Of(sweep.Traces),
        Channels = [.. sweep.Channels.Select(channel => new SweepChannelData { Reading = channel.Reading, IsAbsolute = channel.IsAbsolute })],
    };
}

public sealed record SweepAxisData
{
    [Description("voltage: the source on a net. supply: the sources on two nets, the value on subject and minus the value on opposite. "
        + "current: a current source, in A. resistance: a resistor, in Ω. trimmer: its position in %. temperature: of all parts, in °C.")]
    public required SweepKind Kind { get; init; }

    [Description("The net or the part, such as \"V+\" or \"RV1\". Null for the temperature.")]
    public string? Subject { get; init; }

    [Description("The other net of a supply, such as \"V-\".")]
    public string? Opposite { get; init; }

    public required decimal From { get; init; }

    public required decimal To { get; init; }

    public required decimal Step { get; init; }

    internal SweepAxis ToAxis() => new(new(Kind, Subject, Opposite), From, To, Step);

    internal static SweepAxisData Of(SweepAxis axis) => new()
    {
        Kind = axis.Parameter.Kind,
        Subject = axis.Parameter.Subject,
        Opposite = axis.Parameter.Opposite,
        From = axis.From,
        To = axis.To,
        Step = axis.Step,
    };
}

public sealed record SweepChannelData
{
    [Description("The name of a reading: Ic(Q2), Ib(Q2), Vce(Q2), Vbe(Q2), β(Q2), V(R1), I(R1), P(R1), or a net such as VOUT for its voltage.")]
    public required string Reading { get; init; }

    [Description("Without its sign, to compare an NPN with a PNP.")]
    public bool IsAbsolute { get; init; }
}
