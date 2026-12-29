using System.ComponentModel;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

[Description("How the answer of a circuit to small signals is measured, over a range of frequencies. It never changes the design.")]
public sealed record AcData
{
    [Description("The lowest frequency in Hz, above 0.")]
    public required double From { get; init; }

    [Description("The highest frequency in Hz.")]
    public required double To { get; init; }

    [Description("Points per decade, or in all when it is not logarithmic. At most 2000 frequencies. 100 per decade is fine for most; a sharp resonance needs more.")]
    public required int Points { get; init; }

    [Description("Whether every decade gets the same number of points.")]
    public bool IsLogarithmic { get; init; } = true;

    [Description("Where the signal comes in. Null as long as nobody chose; nothing can be measured then.")]
    public ExcitationData? Excitation { get; init; }

    [Description("A parameter: everything is measured for each of its values. Null for none.")]
    public SweepAxisData? Traces { get; init; }

    [Description("Whether the traces are measured. When it is off they only remember how they were set.")]
    public bool HasTraces { get; init; } = true;

    internal AcSetup ToSetup() =>
        new(new(From, To, Points, IsLogarithmic), Excitation?.ToExcitation(), Traces?.ToAxis(), HasTraces);

    internal static AcData Of(AcSetup setup) => new()
    {
        From = setup.Frequencies.From,
        To = setup.Frequencies.To,
        Points = setup.Frequencies.Points,
        IsLogarithmic = setup.Frequencies.IsLogarithmic,
        Excitation = setup.Excitation is { } excitation ? ExcitationData.Of(excitation) : null,
        Traces = setup.Traces is { } traces ? SweepAxisData.Of(traces) : null,
        HasTraces = setup.HasTraces,
    };
}

[Description("The small signal, on top of the direct voltage or current of one supply. All others have none.")]
public sealed record ExcitationData
{
    [Description("voltage: a supply that keeps a voltage. current: a supply that drives a current, or a current source in the schematic.")]
    public required ExcitationKind Kind { get; init; }

    [Description("The supply or the part, such as \"V1\".")]
    public required string Subject { get; init; }

    [Description("In V or A. It does not change a ratio, and nothing clips however large it is: the measurement is linear.")]
    public double Amplitude { get; init; } = 1;

    [Description("In degrees. It does not change a ratio.")]
    public double Phase { get; init; }

    internal Excitation ToExcitation() => new(Kind, Subject, Amplitude, Phase);

    internal static ExcitationData Of(Excitation excitation) =>
        new() { Kind = excitation.Kind, Subject = excitation.Subject, Amplitude = excitation.Amplitude, Phase = excitation.Phase };
}

public sealed record AcChannelData
{
    [Description("The name of a reading: a net such as VOUT for its voltage, V(R1), I(R1), Ic(Q2), Ib(Q2), Vce(Q2) or Vbe(Q2), or of an instrument V1.Voltage or V1.Current.")]
    public required string Reading { get; init; }

    [Description("The reading it is divided by, such as VIN. Null to look at it by itself. A voltage divided by a current is an impedance in Ω.")]
    public string? Reference { get; init; }

    [Description("gain: in dB, only with a reference of the same unit. magnitude: the ratio itself. phase: from -180 to 180°. "
        + "unwrappedPhase: without jumps. groupDelay: in s.")]
    public required AcQuantity Quantity { get; init; }

    internal AcChannel ToChannel() => new(Reading, Reference, Quantity);

    internal static AcChannelData Of(AcChannel channel) =>
        new() { Reading = channel.Reading, Reference = channel.Reference, Quantity = channel.Quantity };
}
