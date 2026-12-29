namespace Manhattan.Domain.Simulation;

/// <summary>
/// An instrument on the bench that plots what other instruments read against each other. It is not connected to the
/// circuit. It says what is along the axes; the points are collected by who looks at the bench, and are not part of the design.
/// </summary>
/// <param name="Name">How it is known on the bench, such as P1.</param>
/// <param name="X">A reading of an instrument, such as "VCE.Current", or a formula with them. Empty when nobody chose.</param>
/// <param name="Y">The same, such as "VCE.Current / IB.Current".</param>
/// <param name="Series">The same: every value of it has points of its own, in a colour of its own. Empty: all points are alike.</param>
public sealed record Plotter(string Name, string X, string Y, bool IsLogX, bool IsLogY, string Series = "")
{
    internal void Check()
    {
        if (Name.Trim().Length == 0 || Name != Name.Trim())
        {
            throw new DomainException("A plotter needs a name, such as P1, without spaces around it.");
        }

        InstrumentFormula.Check(X, $"What is along an axis of {Name}");
        InstrumentFormula.Check(Y, $"What is along an axis of {Name}");
        InstrumentFormula.Check(Series, $"What the series of {Name} are by");
    }

    /// <summary>What is along an axis and is no formula with these readings. An axis that nobody chose is no problem.</summary>
    internal IEnumerable<string> ProblemsWith(IReadOnlyDictionary<string, string> readings)
    {
        foreach (var (axis, formula) in new[] { ("x", X), ("y", Y), ("series", Series) })
        {
            if (formula.Length > 0 && ProblemIn(formula) is { } problem)
            {
                yield return $"{Name}, {axis}: {problem}";
            }
        }

        string? ProblemIn(string formula)
        {
            try
            {
                InstrumentFormula.Parse(formula, readings, "reading");
                return null;
            }
            catch (DomainException problem)
            {
                return problem.Message;
            }
        }
    }

    /// <summary>The same plotter, when an instrument that it reads is called otherwise.</summary>
    internal Plotter WithInstrumentRenamed(string name, string newName)
    {
        string Renamed(string formula) => InstrumentFormula.WithInstrumentRenamed(formula, name, newName);
        return this with { X = Renamed(X), Y = Renamed(Y), Series = Renamed(Series) };
    }
}
