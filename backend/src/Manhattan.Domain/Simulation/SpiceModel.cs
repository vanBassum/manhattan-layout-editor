using System.Collections.Immutable;
using System.Globalization;
using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

public enum ModelKind
{
    Npn,
    Pnp,
    Diode,
}

/// <summary>
/// How a transistor or diode behaves, as numbers. The text of a model is only read here and goes nowhere else: the
/// simulator can be made to run commands by what is in its input.
/// </summary>
public sealed partial class SpiceModel
{
    private const int MaxLength = 10_000;

    private static readonly ImmutableHashSet<string> TransistorParameters =
    [
        "IS", "IBE", "IBC", "BF", "NF", "VAF", "VA", "IKF", "IK", "ISE", "NE", "BR", "NR", "VAR", "VB", "IKR", "ISC", "NC",
        "RB", "IRB", "RBM", "RE", "RC",
        "CJE", "VJE", "PE", "MJE", "ME", "TF", "XTF", "VTF", "ITF", "PTF", "CJC", "VJC", "PC", "MJC", "MC", "XCJC", "TR",
        "CJS", "CCS", "VJS", "PS", "MJS", "MS", "XTB", "EG", "XTI", "FC", "KF", "AF", "TNOM",
    ];

    private static readonly ImmutableHashSet<string> DiodeParameters =
    [
        "IS", "RS", "N", "TT", "CJO", "CJ0", "VJ", "PB", "M", "MJ", "EG", "XTI", "FC", "BV", "IBV", "NBV", "IKF", "IK", "IKR",
        "ISR", "NR", "KF", "AF", "TNOM",
    ];

    /// <summary>They make LTspice use another kind of diode, so without them it would not be this diode.</summary>
    private static readonly ImmutableHashSet<string> IdealDiodeParameters = ["RON", "ROFF", "VFWD", "VREV"];

    /// <summary>As its maker calls it.</summary>
    public string Name { get; }

    public ModelKind Kind { get; }

    /// <summary>By name, in capitals.</summary>
    public ImmutableSortedDictionary<string, double> Parameters { get; }

    /// <summary>What the model also says and the simulator has no use for, such as "VCEO" and "MFG".</summary>
    public ImmutableArray<string> Unused { get; }

    /// <summary>Where it comes from.</summary>
    public string Origin { get; }

    public SpiceModel(
        string name, ModelKind kind, IEnumerable<KeyValuePair<string, double>> parameters, IEnumerable<string> unused, string origin)
    {
        if (string.IsNullOrWhiteSpace(origin))
        {
            throw new DomainException($"Say where the model {name} comes from, such as its library or website.");
        }

        Name = name;
        Kind = kind;
        Parameters = parameters.ToImmutableSortedDictionary(StringComparer.Ordinal);
        Unused = [.. unused];
        Origin = origin.Trim();
        if (Parameters.FirstOrDefault(parameter => !ParameterPattern().IsMatch(parameter.Key) || !double.IsFinite(parameter.Value))
            is { Key: { } wrong })
        {
            throw new DomainException($"The model {name} has a parameter \"{wrong}\" that cannot be used.");
        }
    }

    /// <param name="text">A .model of a transistor or diode, as in a SPICE library.</param>
    public static SpiceModel Parse(string text, string origin)
    {
        if (text.Length > MaxLength)
        {
            throw new DomainException($"This is too long for one model. Give only its .model, of at most {MaxLength} characters.");
        }

        var match = ModelPattern().Match(OnOneLine(text));
        if (!match.Success)
        {
            throw new DomainException("A model looks like \".model BC546 NPN(IS=2.4E-14 BF=294 …)\".");
        }

        var (name, type, list) = (match.Groups["name"].Value, match.Groups["type"].Value, match.Groups["list"].Value.Trim());
        var kind = type.ToUpperInvariant() switch
        {
            "NPN" => ModelKind.Npn,
            "PNP" => ModelKind.Pnp,
            "D" => ModelKind.Diode,
            _ => throw new DomainException($"{name} is a model of the type {type}. Only NPN, PNP and D can be used."),
        };
        if (list.StartsWith('(') && list.EndsWith(')'))
        {
            list = list[1..^1];
        }

        if (SettingPattern().Replace(list, "").Trim(' ', ',') is { Length: > 0 } rest)
        {
            throw new DomainException($"The model {name} has something that is no parameter: \"{Start(rest)}\".");
        }

        var known = kind == ModelKind.Diode ? DiodeParameters : TransistorParameters;
        var parameters = new Dictionary<string, double>();
        var unused = new List<string>();
        foreach (Match setting in SettingPattern().Matches(list))
        {
            var (parameter, value) = (setting.Groups["name"].Value.ToUpperInvariant(), setting.Groups["value"].Value);
            if (parameter == "LEVEL" && ParseNumber(value) is not 1)
            {
                throw new DomainException($"The model {name} is of level {value}. Only level 1 can be used.");
            }

            if (kind == ModelKind.Diode && IdealDiodeParameters.Contains(parameter))
            {
                throw new DomainException($"The model {name} is an idealised diode of LTspice ({parameter}). It needs a model with IS and N.");
            }

            if (known.Contains(parameter))
            {
                var number = ParseNumber(value)
                    ?? throw new DomainException($"The model {name} has \"{Start(value)}\" for {parameter}, which is no number.");
                if (!parameters.TryAdd(parameter, number))
                {
                    throw new DomainException($"The model {name} gives {parameter} twice.");
                }
            }
            else if (parameter != "LEVEL")
            {
                unused.Add(parameter);
            }
        }

        return parameters.Count > 0
            ? new(name, kind, parameters, unused.Distinct(), origin)
            : throw new DomainException($"The model {name} has no parameters.");
    }

    /// <summary>A line with a + goes on with the one before it. Comments go.</summary>
    private static string OnOneLine(string text)
    {
        var joined = "";
        foreach (var line in text.Split('\n').Select(line => CommentPattern().Replace(line, "").Trim()).Where(line => line.Length > 0))
        {
            joined = line switch
            {
                ['+', .. var more] when joined.Length > 0 => $"{joined} {more}",
                _ when joined.Length == 0 => line,
                _ => throw new DomainException($"Only one .model can be given at a time. After it comes \"{Start(line)}\"."),
            };
        }

        return joined;
    }

    /// <summary>As SPICE reads it: M is milli and MEG is mega, in any case, and a unit after it means nothing.</summary>
    private static double? ParseNumber(string text)
    {
        if (NumberPattern().Match(text) is not { Success: true } match)
        {
            return null;
        }

        var suffix = match.Groups["suffix"].Value.ToUpperInvariant();
        var scale = suffix switch
        {
            ['M', 'E', 'G', ..] => 6,
            ['M', 'I', 'L', ..] => (int?)null,
            ['T', ..] => 12,
            ['G', ..] => 9,
            ['K', ..] => 3,
            ['M', ..] => -3,
            ['U' or 'µ' or 'Μ', ..] => -6,
            ['N', ..] => -9,
            ['P', ..] => -12,
            ['F', ..] => -15,
            ['A', ..] => -18,
            _ => 0,
        };
        var exponent = match.Groups["exponent"] is { Success: true } written ? int.Parse(written.Value, CultureInfo.InvariantCulture) : 0;
        return scale is null
            ? null
            : double.Parse($"{match.Groups["number"].Value}e{exponent + scale}", NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    private static string Start(string text) => text.Length <= 40 ? text : $"{text[..40]}…";

    [GeneratedRegex(@"^\.model\s+(?<name>[^\s()=]{1,60})\s+(?<type>[a-z]+)\s*(?<list>.*)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ModelPattern();

    [GeneratedRegex(@"(?<name>[a-z]\w*)\s*=\s*(?<value>[^\s,()=]+)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SettingPattern();

    [GeneratedRegex(@"^\*.*|;.*|\s\$.*")]
    private static partial Regex CommentPattern();

    [GeneratedRegex(@"^(?<number>[+-]?(\d+\.?\d*|\.\d+))(e(?<exponent>[+-]?\d{1,3}))?(?<suffix>[a-zµμ]*)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex NumberPattern();

    [GeneratedRegex("^[A-Z][A-Z0-9]{0,15}$")]
    private static partial Regex ParameterPattern();
}
