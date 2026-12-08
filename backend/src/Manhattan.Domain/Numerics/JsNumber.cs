using System.Globalization;
using System.Numerics;

namespace Manhattan.Domain.Numerics;

/// <summary>
/// JavaScript's conversions between numbers and strings (ECMA-262), which differ from .NET's in format,
/// in what they accept, and in how they treat the culture (main plan §11.2 #2, #3, #13).
/// </summary>
public static class JsNumber
{
    /// <summary>
    /// Number::toString: String(x), `${x}` and what JSON.stringify writes for a finite number.
    /// The digits are the shortest that round-trip, as .NET's "R" gives them; only the layout is ECMA's:
    /// plain digits for exponents from -7 to 20, else 1.5e-7 or 1e+21. -0 is "0".
    /// </summary>
    public static string ToString(double x)
    {
        if (double.IsNaN(x)) return "NaN";
        if (x == 0) return "0";
        if (double.IsInfinity(x)) return x > 0 ? "Infinity" : "-Infinity";
        if (x < 0) return "-" + ToString(-x);

        var (digits, n) = ShortestDigits(x);
        var k = digits.Length;
        if (k <= n && n <= 21) return digits + new string('0', n - k);
        if (0 < n && n <= 21) return digits[..n] + "." + digits[n..];
        if (-6 < n && n <= 0) return "0." + new string('0', -n) + digits;

        var exponent = n - 1;
        var sign = exponent < 0 ? "-" : "+";
        var mantissa = k == 1 ? digits : digits[..1] + "." + digits[1..];
        return mantissa + "e" + sign + Math.Abs(exponent).ToString(CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// The shortest round-trip digits of positive <paramref name="x"/>, without leading or trailing
    /// zeros, and n such that x = 0.digits × 10^n.
    /// </summary>
    static (string Digits, int N) ShortestDigits(double x)
    {
        var text = x.ToString("R", CultureInfo.InvariantCulture);
        var e = text.IndexOf('E', StringComparison.Ordinal);
        var exponent = e < 0 ? 0 : int.Parse(text.AsSpan(e + 1), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture);
        var mantissa = e < 0 ? text : text[..e];
        var point = mantissa.IndexOf('.', StringComparison.Ordinal);
        var intPart = point < 0 ? mantissa : mantissa[..point];
        var digits = point < 0 ? mantissa : intPart + mantissa[(point + 1)..];
        var n = intPart.Length + exponent;

        var leadingZeros = digits.Length - digits.TrimStart('0').Length;
        return (digits.Trim('0'), n - leadingZeros);
    }

    /// <summary>
    /// Number(s), ECMA-262 StringToNumber: surrounding white space is ignored, an empty string is 0,
    /// 0x/0o/0b give an integer, "Infinity" may be signed, and anything else that is no decimal literal is NaN.
    /// </summary>
    public static double ToNumber(string s)
    {
        var text = JsString.Trim(s);
        if (text.Length == 0) return 0;
        if (text.Length > 2 && text[0] == '0')
        {
            var radix = text[1] switch { 'x' or 'X' => 16, 'o' or 'O' => 8, 'b' or 'B' => 2, _ => 0 };
            if (radix != 0) return NonDecimalInteger(text[2..], radix);
        }
        return DecimalLiteralLength(text) == text.Length ? ParseDecimal(text) : double.NaN;
    }

    /// <summary>
    /// parseFloat(s): the longest decimal literal at the start of the string after white space, or NaN if
    /// there is none. "0x10" gives 0 and "1e" gives 1.
    /// </summary>
    public static double ParseFloat(string s)
    {
        var text = JsString.TrimStart(s).AsSpan();
        var length = DecimalLiteralLength(text);
        return length == 0 ? double.NaN : ParseDecimal(text[..length]);
    }

    static double ParseDecimal(ReadOnlySpan<char> literal)
    {
        var unsigned = literal.TrimStart("+-");
        if (unsigned.SequenceEqual("Infinity")) return literal[0] == '-' ? double.NegativeInfinity : double.PositiveInfinity;
        // .NET parses with correct rounding (IEEE 754), as V8 does, and gives -0 for "-0".
        return double.Parse(literal, NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// How many characters at the start of <paramref name="s"/> form a StrDecimalLiteral: [+-] then
    /// Infinity, or digits with an optional fraction and exponent; 0 if they form none.
    /// </summary>
    static int DecimalLiteralLength(ReadOnlySpan<char> s)
    {
        var i = s.Length > 0 && (s[0] == '+' || s[0] == '-') ? 1 : 0;
        if (s[i..].StartsWith("Infinity")) return i + "Infinity".Length;

        var intDigits = CountDigits(s[i..]);
        i += intDigits;
        var fracDigits = 0;
        if (i < s.Length && s[i] == '.')
        {
            fracDigits = CountDigits(s[(i + 1)..]);
            if (intDigits > 0 || fracDigits > 0) i += 1 + fracDigits;
        }
        if (intDigits == 0 && fracDigits == 0) return 0;

        if (i < s.Length && (s[i] == 'e' || s[i] == 'E'))
        {
            var j = i + 1;
            if (j < s.Length && (s[j] == '+' || s[j] == '-')) j++;
            var expDigits = CountDigits(s[j..]);
            if (expDigits > 0) i = j + expDigits;
        }
        return i;
    }

    static int CountDigits(ReadOnlySpan<char> s)
    {
        var i = 0;
        while (i < s.Length && char.IsAsciiDigit(s[i])) i++;
        return i;
    }

    static double NonDecimalInteger(string digits, int radix)
    {
        var value = BigInteger.Zero;
        foreach (var c in digits)
        {
            var digit = char.IsAsciiDigit(c) ? c - '0'
                : char.IsAsciiLetterLower(c) ? c - 'a' + 10
                : char.IsAsciiLetterUpper(c) ? c - 'A' + 10
                : radix;
            if (digit >= radix) return double.NaN;
            value = value * radix + digit;
        }
        return (double)value;
    }
}
