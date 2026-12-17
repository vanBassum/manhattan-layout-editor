namespace Manhattan.Domain.Library;

/// <summary>What a component does in a circuit, for a simulation.</summary>
public enum Behavior
{
    /// <summary>Nobody said what it does, so a circuit with it cannot be simulated.</summary>
    Unknown,

    /// <summary>It does nothing by itself, such as a connector.</summary>
    None,
    Resistor,

    /// <summary>Its wiper is the pin W. The position counts from the first of the two other pins.</summary>
    Trimmer,
    Capacitor,

    /// <summary>With the pins A and K.</summary>
    Diode,

    /// <summary>With the pins C, B and E.</summary>
    Npn,

    /// <inheritdoc cref="Npn"/>
    Pnp,

    /// <summary>It drives its current out of its second pin.</summary>
    CurrentSource,
    Inductor,
}
