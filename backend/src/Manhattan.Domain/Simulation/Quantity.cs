using System.Globalization;
using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// The value of a part as a number: "4k7", "2.2uF", "2R2", "80 Ω", "1mA". A capital M is mega, as it is written on parts.
/// It can have as many decimals as a step of a sweep.
/// </summary>
public static partial class Quantity
{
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
