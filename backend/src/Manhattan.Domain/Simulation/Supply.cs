namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench that drives the circuit: it is connected to two nets by their names, and it is not part of
/// the schematic. Both deliver what they drive out of <see cref="Positive"/>, and take it back in at <see cref="Negative"/>.
/// </summary>
/// <param name="Name">How it is known on the bench, such as V1.</param>
/// <param name="Value">In V between its ends for a voltage, in A through it for a current. Does not count with a formula.</param>
/// <param name="Formula">What the value follows from, such as "IC.Current / 10". Empty: it is the value itself.</param>
public sealed record Supply(string Name, SupplyKind Kind, double Value, string Positive, string Negative, string Formula = "")
{
    /// <summary>What a formula calls what it keeps.</summary>
    internal string Setting => Kind == SupplyKind.Voltage ? $"{Name}.Voltage" : $"{Name}.Current";

    internal string Unit => Kind == SupplyKind.Voltage ? "V" : "A";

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

        InstrumentFormula.Check(Formula, $"The formula of {Name}");

        if (Positive == Negative)
        {
            throw new DomainException($"Both ends of {Name} are on {Positive}. Connect them to two different terminals.");
        }
    }

    /// <summary>The same supply, when an instrument that its formula names is called otherwise.</summary>
    internal Supply WithInstrumentRenamed(string name, string newName) =>
        this with { Formula = InstrumentFormula.WithInstrumentRenamed(Formula, name, newName) };
}

public enum SupplyKind
{
    /// <summary>Keeps the voltage between its ends.</summary>
    Voltage,

    /// <summary>Drives its current, whatever voltage that takes.</summary>
    Current,
}
