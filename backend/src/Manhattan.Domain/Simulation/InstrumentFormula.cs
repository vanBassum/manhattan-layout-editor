using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// A formula with what instruments read or are set to, such as "IC.Current / 10". It is kept as text: whoever looks at
/// the bench works it out.
/// </summary>
internal static class InstrumentFormula
{
    private const int MaxLength = 200;

    /// <param name="subject">What the formula is for, such as "The current of IB".</param>
    public static void Check(string formula, string subject)
    {
        if (formula.Length > MaxLength)
        {
            throw new DomainException($"{subject} has at most {MaxLength} characters.");
        }
    }

    /// <summary>The same formula, when an instrument that it names is called otherwise.</summary>
    public static string WithInstrumentRenamed(string formula, string name, string newName) =>
        Regex.Replace(formula, $@"(?<![\w.]){Regex.Escape(name)}(?=\.(Voltage|Current|Power|Value|Start|End|Points)\b)", _ => newName);
}
