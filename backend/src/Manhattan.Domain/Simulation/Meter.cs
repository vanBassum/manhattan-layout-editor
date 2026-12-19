namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench that measures the direct voltage between two nets, by their names. It is not part of the
/// schematic, and it takes no current.
/// </summary>
/// <param name="Name">How it is known on the bench, such as M1.</param>
/// <param name="Positive">The voltage is measured here, from <see cref="Negative"/>.</param>
public sealed record Meter(string Name, string Positive, string Negative)
{
    internal void Check()
    {
        if (Name.Trim().Length == 0 || Name != Name.Trim())
        {
            throw new DomainException("A meter needs a name, such as M1, without spaces around it.");
        }

        if (Positive == Negative)
        {
            throw new DomainException($"Both ends of {Name} are on {Positive}. Connect them to two different terminals.");
        }
    }
}
