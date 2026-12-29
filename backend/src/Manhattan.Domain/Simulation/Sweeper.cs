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
/// <param name="Quantity">What its value is, and so its unit.</param>
/// <param name="StartFormula">What the start follows from, such as "V1.Voltage / 2". Empty: it is <paramref name="Start"/> itself.</param>
/// <param name="EndFormula">The same for the end.</param>
/// <param name="PointsFormula">The same for the number of points.</param>
public sealed record Sweeper(
    string Name,
    double Start,
    double End,
    int Points,
    bool IsLog,
    SweepSeries? Series = null,
    SweepQuantity Quantity = SweepQuantity.Number,
    string StartFormula = "",
    string EndFormula = "",
    string PointsFormula = "")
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

        InstrumentFormula.Check(StartFormula, $"The formula for the start of {Name}");
        InstrumentFormula.Check(EndFormula, $"The formula for the end of {Name}");
        InstrumentFormula.Check(PointsFormula, $"The formula for the points of {Name}");
    }

    /// <summary>The same sweeper, when an instrument that its formulas name is called otherwise.</summary>
    internal Sweeper WithInstrumentRenamed(string name, string newName) => this with
    {
        StartFormula = InstrumentFormula.WithInstrumentRenamed(StartFormula, name, newName),
        EndFormula = InstrumentFormula.WithInstrumentRenamed(EndFormula, name, newName),
        PointsFormula = InstrumentFormula.WithInstrumentRenamed(PointsFormula, name, newName),
    };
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
