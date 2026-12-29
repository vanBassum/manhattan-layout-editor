namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench that takes a setting of another instrument through a range, while the bench is measured at
/// every step. It is not connected to the circuit. Whoever looks at the bench runs it: the setting itself stays as it is.
/// </summary>
/// <param name="Name">How it is known on the bench, such as S1.</param>
/// <param name="Target">What it changes, such as "IB.Current" for a supply that keeps a current. Empty when nobody chose.</param>
/// <param name="Start">In the unit of the target, as is <paramref name="End"/>. Both are measured.</param>
/// <param name="Points">Not for a series: that has as many as there are between the start and the end.</param>
/// <param name="IsLog">Each value is the same factor from the one before, instead of the same amount. Not for a series.</param>
/// <param name="Series">The round numbers that it goes along, from the start to the end. Null: evenly, in so many points.</param>
public sealed record Sweeper(string Name, string Target, double Start, double End, int Points, bool IsLog, SweepSeries? Series = null)
{
    private const int MaxTarget = 200;
    private const int MinPoints = 2;
    private const int MaxPoints = 1000;

    internal void Check()
    {
        if (Name.Trim().Length == 0 || Name != Name.Trim())
        {
            throw new DomainException("A sweeper needs a name, such as S1, without spaces around it.");
        }

        if (Target.Length > MaxTarget)
        {
            throw new DomainException($"The target of {Name} has at most {MaxTarget} characters.");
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

    /// <summary>The same sweeper, when the instrument that it changes is called otherwise.</summary>
    internal Sweeper WithInstrumentRenamed(string name, string newName) =>
        Enum.GetNames<SupplyKind>().FirstOrDefault(setting => Target == $"{name}.{setting}") is { } setting
            ? this with { Target = $"{newName}.{setting}" }
            : this;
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
