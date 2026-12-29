namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench whose value goes through a range, while the bench is measured at every step. Formulas of
/// other instruments name that value, such as "S1.Value / 10"; the sweeper does not know which.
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

    /// <summary>Its values are swept as decimals, which go up to 7.9e28, in steps of 1e-28.</summary>
    private const double Largest = 1e28;
    private const double Smallest = 1e-20;

    /// <summary>Where it is in its range during a measurement. Null while it does not run. It is never stored.</summary>
    internal double? Position { get; init; }

    /// <summary>What a formula calls its value.</summary>
    internal string Setting => $"{Name}.Value";

    /// <summary>Empty for a plain number.</summary>
    internal string Unit => Quantity switch
    {
        SweepQuantity.Voltage => "V",
        SweepQuantity.Current => "A",
        SweepQuantity.Temperature => "°C",
        _ => "",
    };

    internal static bool CanHavePoints(double points) => points is >= MinPoints and <= MaxPoints && double.IsInteger(points);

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

        if (!CanHavePoints(Points))
        {
            throw new DomainException($"{Name} takes {MinPoints} to {MaxPoints} points, not {Points}.");
        }

        InstrumentFormula.Check(StartFormula, $"The formula for the start of {Name}");
        InstrumentFormula.Check(EndFormula, $"The formula for the end of {Name}");
        InstrumentFormula.Check(PointsFormula, $"The formula for the points of {Name}");
    }

    /// <summary>Why it cannot go through its range. Null when it can. Its formulas have to be numbers.</summary>
    /// <remarks>Not refused when it is set: who changes one field after the other passes such a range.</remarks>
    internal string? Problem
    {
        get
        {
            var name = Series?.Name() ?? "Log";
            if (IsLog || Series is not null)
            {
                if (Start <= 0 || End <= 0)
                {
                    return $"{name} needs a start and an end above 0.";
                }

                if (Start < Smallest || End < Smallest)
                {
                    return "The start or the end is too close to 0.";
                }
            }

            if (Math.Abs(Start) > Largest || Math.Abs(End) > Largest)
            {
                return "The start or the end is too large.";
            }

            if (Start == End)
            {
                return "The start and the end are the same.";
            }

            return Series is null ? null : Values.Take(MaxPoints + 1).Count() switch
            {
                0 => $"{name} has nothing between the start and the end.",
                1 => $"{name} has only one value between the start and the end.",
                > MaxPoints => $"More than {MaxPoints} points.",
                _ => null,
            };
        }
    }

    /// <summary>Every value it has, from the start to the end. Only without a <see cref="Problem"/>.</summary>
    internal IEnumerable<double> Values => Series is { } series
        ? RoundNumbers.Between(Start, End, series)
        : Enumerable.Range(0, Points).Select(k => (double)k / (Points - 1)).Select(part => Simulation.Quantity.Rounded(
            IsLog ? Start * Math.Pow(End / Start, part) : Start + ((End - Start) * part)));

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
