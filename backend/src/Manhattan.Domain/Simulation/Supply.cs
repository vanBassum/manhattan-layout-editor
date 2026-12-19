namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench that drives the circuit: it is connected to two nets by their names, and it is not part of
/// the schematic. Both deliver what they drive out of <see cref="Positive"/>, and take it back in at <see cref="Negative"/>.
/// </summary>
/// <param name="Name">How it is known on the bench, such as V1.</param>
/// <param name="Value">In V between its ends for a voltage, in A through it for a current.</param>
public sealed record Supply(string Name, SupplyKind Kind, double Value, string Positive, string Negative)
{
    internal void Check()
    {
        if (Name.Trim().Length == 0 || Name != Name.Trim())
        {
            throw new DomainException("A supply needs a name, such as V1, without spaces around it.");
        }

        if (!double.IsFinite(Value))
        {
            throw new DomainException($"{Name} needs a {(Kind == SupplyKind.Voltage ? "voltage" : "current")}.");
        }

        if (Positive == Negative)
        {
            throw new DomainException($"Both ends of {Name} are on {Positive}. Connect them to two different terminals.");
        }
    }
}

public enum SupplyKind
{
    /// <summary>Keeps the voltage between its ends.</summary>
    Voltage,

    /// <summary>Drives its current, whatever voltage that takes.</summary>
    Current,
}
