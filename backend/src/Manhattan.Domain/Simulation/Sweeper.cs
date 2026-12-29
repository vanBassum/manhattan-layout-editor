namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench whose value goes through a range, while the bench is measured at every step. Formulas of
/// other instruments name that value, such as "S1.Value / 10"; the sweeper does not know which. Whoever looks at the
/// bench runs it.
/// </summary>
/// <param name="Name">How it is known on the bench, such as S1.</param>
/// <param name="Start">In the unit of the quantity, as is <paramref name="End"/>. Its value while it does not run.</param>
/// <param name="Points">Not for a series: that has as many as there are between the start and the end.</param>
/// <param name="IsLog">Each value is the same factor from the one before, instead of the same amount. Not for a series.</param>
/// <param name="Series">The round numbers that it goes along, from the start to the end. Null: evenly, in so many points.</param>
/// <param name="Quantity">What its value is. It only says how the value is written: a formula reckons with the number.</param>
public sealed record Sweeper(
    string Name,
    double Start,
    double End,
    int Points,
    bool IsLog,
    SweepSeries? Series = null,
    SweepQuantity Quantity = SweepQuantity.Number)
{
    private const int MinPoints = 2;
    private const int MaxPoints = 1000;

    internal void Check()
    {
        if (Name.Trim().Length == 0 || Name != Name.Trim())
        {
            throw new DomainException("A sweeper needs a name, such as S1, without spaces around it.");
        }


        if (!double.IsFinite(Start) || !double.IsFinite(End))
        {
            throw new DomainException($"{Name} needs a start and an end.");
        }

        if (Points is < MinPoints or > MaxPoints)
        {
            throw new DomainException($"{Name} takes {MinPoints} to {MaxPoints} points, not {Points}.");
        }
    }
}

public enum SweepQuantity
{
    /// <summary>Without a unit, such as a factor.</summary>
    Number,

    /// <summary>In V.</summary>
    Voltage,

    /// <summary>In A.</summary>
    Current,

    /// <summary>In °C.</summary>
    Temperature,
}

/// <summary>Round numbers that are the same in every decade.</summary>
public enum SweepSeries
{
    /// <summary>1, 2, 5, 10 and so on.</summary>
    OneTwoFive,
    E6,
    E12,
    E24,
}
