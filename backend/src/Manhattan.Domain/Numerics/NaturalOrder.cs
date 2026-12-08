using System.Globalization;

namespace Manhattan.Domain.Numerics;

/// <summary>
/// The editor's naturalCompare (netlist.ts): ICU collation with numeric ordering, so "R2" sorts before
/// "R10". The editor used the browser's locale; the backend fixes it to "en" (main plan §11.2 #5).
/// Needs ICU: the process must not run with invariant globalization.
/// </summary>
public static class NaturalOrder
{
    static readonly CompareInfo English = CultureInfo.GetCultureInfo("en").CompareInfo;

    /// <summary>Negative, zero or positive, like Intl.Collator('en', { numeric: true }).compare.</summary>
    public static int Compare(string a, string b) => English.Compare(a, b, CompareOptions.NumericOrdering);

    public static IComparer<string> Comparer { get; } = Comparer<string>.Create(Compare);
}
