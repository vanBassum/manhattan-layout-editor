namespace Manhattan.Domain.Simulation;

/// <summary>Something that has to be known or done before the circuit can be measured.</summary>
/// <param name="Subject">What it is about: a net or an instrument for <see cref="GapKind.Bench"/>, a value for <see cref="GapKind.Model"/>, and else a part.</param>
public sealed record CircuitGap(GapKind Kind, string? Subject, string Message);

/// <summary>Where a gap has to be filled.</summary>
public enum GapKind
{
    /// <summary>In the drawing of the circuit.</summary>
    Schematic,

    /// <summary>In the value of a part.</summary>
    Value,

    /// <summary>By what its component is said to do.</summary>
    Behavior,

    /// <summary>By an instrument on the bench.</summary>
    Bench,
    Trimmer,
    Model,
}
