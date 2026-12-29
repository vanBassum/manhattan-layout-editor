using System.Globalization;
using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// How values are written. The value of a part as a number: "4k7", "2.2uF", "2R2", "80 Ω", "1mA". A capital M is mega, as it is written on parts.
/// It can have as many decimals as a step of a sweep.
/// </summary>
public static partial class Quantity
{
    private static readonly (double Scale, string Prefix)[] Prefixes =
        [(1e9, "G"), (1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"), (1e-6, "µ"), (1e-9, "n"), (1e-12, "p")];

    /// <summary>A level, an angle, a percentage or a ratio is never written with a prefix, as "-600 mdB" or "20 m%".</summary>
    private static readonly string[] UnitsWithPrefix = ["V", "A", "W", "Ω", "S", "F", "H", "Hz", "s"];

    /// <summary>Three digits that count, with the prefix that fits, such as "438 µA". The viewer does the same with what it writes.</summary>
    public static string Text(double value, string unit)
    {
        const int digits = 3;
        var rounded = RoundedTo(digits, value);
        if (!UnitsWithPrefix.Contains(unit))
        {
            return $"{rounded.ToString(CultureInfo.InvariantCulture)} {unit}".TrimEnd();
        }

        var (scale, prefix) = Prefixes.FirstOrDefault(prefix => Math.Abs(rounded) >= prefix.Scale);
        return prefix is null
            ? $"0 {unit}"
            : $"{(rounded / scale).ToString($"G{digits}", CultureInfo.InvariantCulture)} {prefix}{unit}";
    }

    /// <summary>Without what calculating adds, as in 0.30000000000000004.</summary>
    internal static double Rounded(double value) => RoundedTo(12, value);

    private static double RoundedTo(int digits, double value) =>
        double.Parse(value.ToString($"E{digits - 1}", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);

    /// <param name="unit">The unit it may be written with: "Ω", "F", "H" or "A".</param>
    /// <returns>Null when it cannot be read.</returns>
    public static double? Parse(string text, string unit)
    {
        var match = Pattern().Match(text.Trim());
        if (!match.Success)
        {
            return null;
        }

        var (whole, prefix, after) = (match.Groups["number"].Value.Replace(',', '.'), match.Groups["prefix"].Value, match.Groups["after"].Value);
        var written = match.Groups["unit"].Value switch { "ohm" or "Ohm" or "ohms" or "\u2126" => "Ω", var other => other };
        if ((written.Length > 0 && written != unit) || (prefix == "R" && unit != "Ω"))
        {
            return null;
        }

        // Digits after the prefix are decimals, so they only go with a prefix and a whole number.
        if (after.Length > 0 && (prefix.Length == 0 || whole.Contains('.', StringComparison.Ordinal)))
        {
            return null;
        }

        var exponent = prefix switch
        {
            "p" => -12,
            "n" => -9,
            "u" or "µ" or "μ" => -6,
            "m" => -3,
            "k" or "K" => 3,
            "M" => 6,
            "G" => 9,
            _ => 0,
        };
        return double.Parse($"{whole}{(after.Length > 0 ? "." : "")}{after}e{exponent}", NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    [GeneratedRegex(@"^(?<number>[0-9]{1,15}([.,][0-9]{1,28})?)\s*(?<prefix>[pnuµμmkKMGR]?)(?<after>[0-9]{0,15})\s*(?<unit>Ω|\u2126|[Oo]hm|ohms|F|H|A)?$")]
    private static partial Regex Pattern();
}
