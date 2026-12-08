using System.Globalization;

namespace Manhattan.Domain.Numerics;

/// <summary>
/// JavaScript's white space, which .NET's char.IsWhiteSpace nearly but not exactly matches: JS counts
/// the BOM (U+FEFF) and not U+0085 or the other C0 separators.
/// </summary>
public static class JsString
{
    /// <summary>ECMA-262 WhiteSpace or LineTerminator: what trim and Number(s) skip.</summary>
    public static bool IsWhiteSpace(char c) =>
        c is '\t' or '\v' or '\f' or '\uFEFF' or '\n' or '\r' or '\u2028' or '\u2029'
        || CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.SpaceSeparator;

    /// <summary>String.prototype.trim.</summary>
    public static string Trim(string s)
    {
        var start = StartOfText(s);
        var end = s.Length;
        while (end > start && IsWhiteSpace(s[end - 1])) end--;
        return s[start..end];
    }

    /// <summary>String.prototype.trimStart.</summary>
    public static string TrimStart(string s) => s[StartOfText(s)..];

    static int StartOfText(string s)
    {
        var i = 0;
        while (i < s.Length && IsWhiteSpace(s[i])) i++;
        return i;
    }
}
