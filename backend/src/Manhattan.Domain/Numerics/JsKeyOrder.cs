namespace Manhattan.Domain.Numerics;

/// <summary>
/// The order in which JavaScript lists an object's keys: array indices ("0" to "4294967294", no leading
/// zeros) first and ascending, then the other keys in insertion order (main plan §11.2 #9). An
/// <see cref="OrderedDictionary{TKey, TValue}"/> keeps insertion order only, so a port that iterates a
/// TS Record (leads, footprints, models, trimmers) iterates <see cref="Ordered{T}"/> instead.
/// </summary>
public static class JsKeyOrder
{
    public static bool IsArrayIndex(string key)
    {
        if (key.Length == 0 || key.Length > 10) return false;
        if (key.Length > 1 && key[0] == '0') return false;
        foreach (var c in key) if (!char.IsAsciiDigit(c)) return false;
        return ulong.Parse(key, System.Globalization.CultureInfo.InvariantCulture) <= 4294967294;
    }

    /// <summary>The entries in JS key order; stable, so the other keys keep their order.</summary>
    public static IEnumerable<KeyValuePair<string, T>> Ordered<T>(IEnumerable<KeyValuePair<string, T>> entries)
    {
        var list = entries.ToList();
        var indices = list.Where(e => IsArrayIndex(e.Key)).OrderBy(e => uint.Parse(e.Key, System.Globalization.CultureInfo.InvariantCulture));
        return indices.Concat(list.Where(e => !IsArrayIndex(e.Key)));
    }
}
