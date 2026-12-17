using System.ComponentModel;
using Manhattan.Domain.Limits;

namespace Manhattan.Application.Limits;

[Description("What a kind of part can take, as its datasheet says: the absolute maximum ratings. It does not depend on the SPICE model. "
    + "Take only what the datasheet says, for the maker and the package that are used, and leave out what it does not say.")]
public sealed record LimitSetData
{
    [Description("The value of the parts that it is for by itself, such as \"BD139\": those in one of its packages get it, unless another set "
        + "fits as well. Needs a manufacturer and packages. Null when it has to be chosen with use_limits, as for resistors and "
        + "capacitors: \"10k\" does not say how much power it can take.")]
    public string? Value { get; init; }

    [Description("Who makes it, as the limits differ per maker.")]
    public string? Manufacturer { get; init; }

    [Description("The footprints that it is for, by the names that get_schematic gives, such as \"TO-126\". None for any.")]
    public IReadOnlyList<string> Packages { get; init; } = [];

    [Description("The datasheet, with its revision, such as \"onsemi BD139/D rev. 3\".")]
    public required string Source { get; init; }

    [Description("The web address of the datasheet, for somebody to check it.")]
    public string? Url { get; init; }

    public required IReadOnlyList<LimitData> Limits { get; init; }

    internal LimitSet ToSet(string name) => new(
        name, Value, Manufacturer, Packages, new(Source, Url), Limits.Select(limit => limit.ToLimit()));

    internal static LimitSetData Of(LimitSet set) => new()
    {
        Value = set.Value,
        Manufacturer = set.Manufacturer,
        Packages = set.Packages,
        Source = set.Source.Title,
        Url = set.Source.Url,
        Limits = [.. set.Limits.Select(LimitData.Of)],
    };
}

public sealed record LimitData
{
    [Description("collectorEmitterVoltage: VCEO. collectorBaseVoltage: VCBO. emitterBaseVoltage: VEBO. collectorCurrent, baseCurrent and "
        + "forwardCurrent: the continuous ones. peakCollectorCurrent, peakBaseCurrent and peakForwardCurrent: for a pulse, ICM, IBM and IFRM. reverseVoltage: of a diode, or of an electrolytic capacitor the "
        + "wrong way around. voltage: across a resistor, trimmer or capacitor. wiperCurrent: of a trimmer. power: what it can dissipate.")]
    public required LimitKind Kind { get; init; }

    [Description("In V, A or W. Never below 0, also for a PNP.")]
    public required double Max { get; init; }

    [Description("For a power, and only for that: for which temperature it is given.")]
    public PowerConditionData? At { get; init; }

    [Description("For a peak, and only for that: for which pulses it is given. Without it nothing can be said about a real pulse.")]
    public PulseConditionData? Pulse { get; init; }

    [Description("What else the datasheet says about it, such as \"Base open\".")]
    public string? Condition { get; init; }

    [Description("The page of the datasheet.")]
    public int? Page { get; init; }

    internal Limit ToLimit() => new(Kind, Max, At?.ToCondition(), Condition, Page, Pulse is null ? null : new(Pulse.Seconds, Pulse.DutyCycle));

    internal static LimitData Of(Limit limit) => new()
    {
        Kind = limit.Kind,
        Max = limit.Max,
        At = limit.At is { } at ? PowerConditionData.From(at) : null,
        Pulse = limit.Pulse is { } pulse ? new() { Seconds = pulse.Seconds, DutyCycle = pulse.DutyCycle } : null,
        Condition = limit.Condition,
        Page = limit.Page,
    };
}

public sealed record PulseConditionData
{
    [Description("How long a pulse takes at most, in s: tp. Null when the datasheet does not say.")]
    public double? Seconds { get; init; }

    [Description("The part of the time that there is a pulse at most, in percent. Null when the datasheet does not say.")]
    public double? DutyCycle { get; init; }
}

public sealed record PowerConditionData
{
    [Description("The power is allowed up to this temperature, in °C.")]
    public required double Celsius { get; init; }

    [Description("ambient: of the air, TA. case: of the case, TC, as on a heatsink. These can differ by a factor of ten. With case it can "
        + "only be said when it is certainly too much, as the temperature of the case is not known.")]
    public required ThermalReference Of { get; init; }

    [Description("Where nothing is allowed any more, in °C: nearly always the maximum junction temperature. From a derating in W/°C it is "
        + "celsius + max / derating. Null when the datasheet does not say.")]
    public double? ZeroAt { get; init; }

    internal PowerCondition ToCondition() => new(Celsius, Of, ZeroAt);

    internal static PowerConditionData From(PowerCondition at) => new() { Celsius = at.Celsius, Of = at.Of, ZeroAt = at.ZeroAt };
}
