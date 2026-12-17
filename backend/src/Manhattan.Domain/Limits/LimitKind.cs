using Manhattan.Domain.Library;

namespace Manhattan.Domain.Limits;

/// <summary>What a datasheet can limit. All but the peaks are for as long as it lasts.</summary>
public enum LimitKind
{
    /// <summary>From collector to emitter with the base open: VCEO.</summary>
    CollectorEmitterVoltage,

    /// <summary>From collector to base with the emitter open: VCBO.</summary>
    CollectorBaseVoltage,

    /// <summary>From emitter to base, against the direction in which it conducts: VEBO.</summary>
    EmitterBaseVoltage,
    CollectorCurrent,
    BaseCurrent,

    /// <summary>Of a diode against the direction in which it conducts, and of a capacitor with a plus against that plus.</summary>
    ReverseVoltage,
    ForwardCurrent,

    /// <summary>Across a resistor, a trimmer or a capacitor.</summary>
    Voltage,
    WiperCurrent,
    Power,

    /// <summary>For a pulse of a certain length: ICM.</summary>
    PeakCollectorCurrent,

    /// <summary>For a pulse of a certain length: IBM.</summary>
    PeakBaseCurrent,

    /// <summary>For a pulse of a certain length: IFRM or IFSM.</summary>
    PeakForwardCurrent,
}

public static class LimitKinds
{
    /// <summary>The current that is allowed all the time, of a peak that is allowed for a moment. Null when it is no peak.</summary>
    public static LimitKind? ContinuousOf(LimitKind kind) => kind switch
    {
        LimitKind.PeakCollectorCurrent => LimitKind.CollectorCurrent,
        LimitKind.PeakBaseCurrent => LimitKind.BaseCurrent,
        LimitKind.PeakForwardCurrent => LimitKind.ForwardCurrent,
        _ => null,
    };

    public static string UnitOf(LimitKind kind) => kind switch
    {
        LimitKind.Power => "W",
        _ when ContinuousOf(kind) is not null => "A",
        LimitKind.CollectorCurrent or LimitKind.BaseCurrent or LimitKind.ForwardCurrent or LimitKind.WiperCurrent => "A",
        _ => "V",
    };

    /// <summary>The limits that a component can have. None for what is ideal, or does nothing.</summary>
    public static IReadOnlyList<LimitKind> Of(ComponentDefinition definition) => definition.Behavior switch
    {
        Behavior.Npn or Behavior.Pnp =>
        [
            LimitKind.CollectorEmitterVoltage, LimitKind.CollectorBaseVoltage, LimitKind.EmitterBaseVoltage,
            LimitKind.CollectorCurrent, LimitKind.PeakCollectorCurrent, LimitKind.BaseCurrent, LimitKind.PeakBaseCurrent, LimitKind.Power,
        ],
        Behavior.Diode => [LimitKind.ReverseVoltage, LimitKind.ForwardCurrent, LimitKind.PeakForwardCurrent, LimitKind.Power],
        Behavior.Resistor => [LimitKind.Power, LimitKind.Voltage],
        Behavior.Trimmer => [LimitKind.Power, LimitKind.Voltage, LimitKind.WiperCurrent],
        Behavior.Capacitor => definition.IsPolarized ? [LimitKind.Voltage, LimitKind.ReverseVoltage] : [LimitKind.Voltage],
        _ => [],
    };
}
