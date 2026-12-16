namespace Manhattan.Domain;

/// <summary>
/// The order people expect in a parts list: R2 before R10, letters whatever their case. Two texts are only
/// equal when they are the same text, so it can order the keys of a dictionary.
/// </summary>
public sealed class NaturalOrder : IComparer<string>
{
    public static NaturalOrder Comparer { get; } = new();

    public int Compare(string? x, string? y)
    {
        if (x is null || y is null)
        {
            return (x is null ? 0 : 1) - (y is null ? 0 : 1);
        }

        int i = 0, j = 0;
        while (i < x.Length && j < y.Length)
        {
            int order;
            if (char.IsAsciiDigit(x[i]) && char.IsAsciiDigit(y[j]))
            {
                var a = TakeNumber(x, ref i);
                var b = TakeNumber(y, ref j);
                order = a.Length != b.Length ? a.Length - b.Length : a.SequenceCompareTo(b);
            }
            else
            {
                order = char.ToUpperInvariant(x[i++]) - char.ToUpperInvariant(y[j++]);
            }

            if (order != 0)
            {
                return order;
            }
        }

        var rest = (x.Length - i) - (y.Length - j);
        return rest != 0 ? rest : string.CompareOrdinal(x, y);
    }

    /// <summary>The digits from <paramref name="start"/> on, without leading zeros.</summary>
    private static ReadOnlySpan<char> TakeNumber(string text, ref int start)
    {
        var from = start;
        while (start < text.Length && char.IsAsciiDigit(text[start]))
        {
            start++;
        }

        return text.AsSpan(from, start - from).TrimStart('0');
    }
}
