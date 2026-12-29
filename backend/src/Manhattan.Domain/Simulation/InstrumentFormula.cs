using System.Globalization;
using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// A formula with what instruments read or are set to, such as "IC.Current / 10": names, numbers with or without a unit,
/// + - * / and brackets. The viewer works it out in the same way while somebody types; both are held against the
/// examples in shared/formula-examples.json.
/// </summary>
public sealed partial class InstrumentFormula
{
    private const int MaxLength = 200;

    private readonly Term _term;

    /// <summary>The names in it.</summary>
    public IReadOnlySet<string> Uses { get; }

    /// <summary>Such as "A". Empty for a plain number.</summary>
    public string Unit => _term.Unit.ToString();

    /// <param name="ValueIn">Not finite when it has no value, as with a reading that was not there, or a division by 0.</param>
    /// <param name="Unit">A plain number has none, and takes the unit of where it stands: it can be added to volts, or be volts.</param>
    private sealed record Term(Func<IReadOnlyDictionary<string, double>, double> ValueIn, Unit Unit);

    private InstrumentFormula(Term term, IReadOnlySet<string> uses) => (_term, Uses) = (term, uses);

    /// <summary>Refuses what is no formula, also when it adds what is not in the same unit.</summary>
    /// <param name="known">The unit of everything there is to name. The longest name that fits counts, so it can have any character.</param>
    /// <param name="kind">What the names are of, for who wrote another one: "setting" or "reading".</param>
    public static InstrumentFormula Parse(string text, IReadOnlyDictionary<string, string> known, string kind) => new Parser(text, known, kind).Parse();

    /// <returns>Not finite when it has no value.</returns>
    public double ValueIn(IReadOnlyDictionary<string, double> sample) => _term.ValueIn(sample);

    /// <summary>Why it cannot be the value of something in another unit. Null when it can.</summary>
    /// <param name="wanted">Empty for a plain number.</param>
    internal string? ProblemIn(string wanted) => _term.Unit.IsPlain || Unit == wanted
        ? null
        : $"This is in {Unit}, and it has to be {(wanted.Length == 0 ? "a number without a unit" : $"in {wanted}")}.";

    /// <param name="subject">What the formula is for, such as "The current of IB".</param>
    internal static void Check(string formula, string subject)
    {
        if (formula.Length > MaxLength)
        {
            throw new DomainException($"{subject} has at most {MaxLength} characters.");
        }
    }

    /// <summary>The same formula, when an instrument that it names is called otherwise.</summary>
    internal static string WithInstrumentRenamed(string formula, string name, string newName) =>
        Regex.Replace(formula, $@"(?<![\w.]){Regex.Escape(name)}(?=\.(Voltage|Current|Power|Value|Start|End|Points)\b)", _ => newName);

    private sealed class Parser(string text, IReadOnlyDictionary<string, string> known, string kind)
    {
        private readonly List<string> _names = [.. known.Keys.OrderByDescending(name => name.Length)];
        private readonly HashSet<string> _uses = [];
        private string _rest = text.TrimStart();

        public InstrumentFormula Parse()
        {
            var term = Sum();
            return _rest.Length == 0 ? new(term, _uses) : throw new DomainException($"\"{_rest}\" does not belong there.");
        }

        private string Take(int length)
        {
            var taken = _rest[..length];
            _rest = _rest[length..].TrimStart();
            return taken;
        }

        private Term Sum()
        {
            var left = Product();
            while (_rest is ['+' or '-', ..])
            {
                var isPlus = Take(1) == "+";
                var (a, b) = (left, Product());
                if (!a.Unit.IsPlain && !b.Unit.IsPlain && a.Unit != b.Unit)
                {
                    throw new DomainException(isPlus ? $"{a.Unit} and {b.Unit} cannot be added." : $"{b.Unit} cannot be subtracted from {a.Unit}.");
                }

                left = new(
                    isPlus ? sample => a.ValueIn(sample) + b.ValueIn(sample) : sample => a.ValueIn(sample) - b.ValueIn(sample),
                    a.Unit.IsPlain ? b.Unit : a.Unit);
            }

            return left;
        }

        private Term Product()
        {
            var left = Factor();
            while (_rest is ['*' or '/', ..])
            {
                var isTimes = Take(1) == "*";
                var (a, b) = (left, Factor());
                left = isTimes
                    ? new(sample => a.ValueIn(sample) * b.ValueIn(sample), a.Unit * b.Unit)
                    : new(sample => a.ValueIn(sample) / b.ValueIn(sample), a.Unit / b.Unit);
            }

            return left;
        }

        private Term Factor()
        {
            switch (_rest)
            {
                case "":
                    throw new DomainException("The formula is not finished.");
                case ['-', ..]:
                    Take(1);
                    var positive = Factor();
                    return new(sample => -positive.ValueIn(sample), positive.Unit);
                case ['(', ..]:
                    Take(1);
                    var inside = Sum();
                    if (_rest is not [')', ..])
                    {
                        throw new DomainException("A bracket is not closed.");
                    }

                    Take(1);
                    return inside;
            }

            if (_names.Find(IsNext) is { } name)
            {
                Take(name.Length);
                _uses.Add(name);
                return new(sample => sample.TryGetValue(name, out var value) ? value : double.NaN, Simulation.Unit.Called(known[name]));
            }

            if (NumberPattern().Match(_rest) is { Success: true } number)
            {
                Take(number.Length);
                var value = ValueOf(number);
                return new(_ => value, Simulation.Unit.Called(number.Groups["unit"].Value));
            }

            throw new DomainException($"There is no {kind} \"{WordPattern().Match(_rest).Value}\".");
        }

        private bool IsNext(string name) => _rest.StartsWith(name, StringComparison.Ordinal)
            && (_rest.Length == name.Length || !(char.IsAsciiLetterOrDigit(_rest[name.Length]) || _rest[name.Length] == '_'));
    }

    private static double ValueOf(Match number)
    {
        var scale = number.Groups["prefix"].Value switch
        {
            "G" => 1e9,
            "M" => 1e6,
            "k" => 1e3,
            "m" => 1e-3,
            "u" or "µ" => 1e-6,
            "n" => 1e-9,
            "p" => 1e-12,
            _ => 1,
        };
        return Quantity.Rounded(double.Parse(number.Groups["number"].Value.Replace(',', '.'), CultureInfo.InvariantCulture) * scale);
    }

    /// <summary>Such as "10", "1e-3", "10 kΩ" or "5mA".</summary>
    [GeneratedRegex(@"^(?<number>(?:[0-9]+[.,]?[0-9]*|[.,][0-9]+)(?:[eE][+-]?[0-9]+)?)(?:\s*(?<prefix>[GMkmuµnp]?)(?<unit>V|A|W|Ω|S|°C)|\s*(?<prefix>[GMkmuµnp]))?(?![A-Za-z0-9_.])")]
    private static partial Regex NumberPattern();

    [GeneratedRegex(@"^[^\s+*/()-]+|^.")]
    private static partial Regex WordPattern();
}
