using Manhattan.Domain.Library;

namespace Manhattan.Domain.Limits;

/// <summary>What a datasheet can limit. All of them are for as long as it lasts; what is allowed for a moment is not among them.</summary>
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
}

public static class LimitKinds
{
    public static string UnitOf(LimitKind kind) => kind switch
    {
        LimitKind.Power => "W",
        LimitKind.CollectorCurrent or LimitKind.BaseCurrent or LimitKind.ForwardCurrent or LimitKind.WiperCurrent => "A",
        _ => "V",
    };

    /// <summary>The limits that a component can have. None for what is ideal, or does nothing.</summary>
    public static IReadOnlyList<LimitKind> Of(ComponentDefinition definition) => definition.Behavior switch
    {
        Behavior.Npn or Behavior.Pnp =>
        [
            LimitKind.CollectorEmitterVoltage, LimitKind.CollectorBaseVoltage, LimitKind.EmitterBaseVoltage,
            LimitKind.CollectorCurrent, LimitKind.BaseCurrent, LimitKind.Power,
        ],
        Behavior.Diode => [LimitKind.ReverseVoltage, LimitKind.ForwardCurrent, LimitKind.Power],
        Behavior.Resistor => [LimitKind.Power, LimitKind.Voltage],
        Behavior.Trimmer => [LimitKind.Power, LimitKind.Voltage, LimitKind.WiperCurrent],
        Behavior.Capacitor => definition.IsPolarized ? [LimitKind.Voltage, LimitKind.ReverseVoltage] : [LimitKind.Voltage],
        _ => [],
    };
}
