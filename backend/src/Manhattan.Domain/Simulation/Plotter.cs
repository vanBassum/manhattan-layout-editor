using System.Text.RegularExpressions;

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
    private const int MaxFormula = 200;

    internal void Check()
    {
        if (Name.Trim().Length == 0 || Name != Name.Trim())
        {
            throw new DomainException("A plotter needs a name, such as P1, without spaces around it.");
        }

        if (X.Length > MaxFormula || Y.Length > MaxFormula)
        {
            throw new DomainException($"What is along an axis of {Name} has at most {MaxFormula} characters.");
        }

        if (Series.Length > MaxFormula)
        {
            throw new DomainException($"What the series of {Name} are by has at most {MaxFormula} characters.");
        }
    }

    /// <summary>The same plotter, when an instrument that it reads is called otherwise.</summary>
    internal Plotter WithInstrumentRenamed(string name, string newName)
    {
        var reading = new Regex($@"(?<![\w.]){Regex.Escape(name)}(?=\.(Voltage|Current|Power)\b)");
        string Renamed(string formula) => reading.Replace(formula, _ => newName);
        return this with { X = Renamed(X), Y = Renamed(Y), Series = Renamed(Series) };
    }
}
