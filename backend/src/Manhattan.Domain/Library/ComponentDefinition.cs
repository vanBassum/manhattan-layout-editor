using System.Collections.Immutable;
using System.Text.RegularExpressions;

namespace Manhattan.Domain.Library;

/// <summary>A pin of a component. Its name says what it does, such as "B" or "IN+".</summary>
public sealed record PinDefinition(string Number, string? Name = null);

/// <summary>
/// A kind of component: its pins, its symbol, and the packages it comes in, the preferred one first. The symbol and every
/// footprint have exactly the component's pins. One without footprints is never on a board, such as an ideal source.
/// </summary>
public sealed partial class ComponentDefinition
{
    public string Id { get; }

    public string Name { get; }

    public ImmutableArray<PinDefinition> Pins { get; }

    public Symbol Symbol { get; }

    public ImmutableArray<Footprint> Footprints { get; }

    public ComponentDefinition(
        string id, string name, ImmutableArray<PinDefinition> pins, Symbol symbol, ImmutableArray<Footprint> footprints)
    {
        if (!IdPattern().IsMatch(id))
        {
            throw new DomainException(
                $"\"{id}\" is no id for a component: use small letters, digits and dashes, such as \"lm1875\".");
        }

        if (string.IsNullOrWhiteSpace(name))
        {
            throw new DomainException($"The component \"{id}\" needs a name.");
        }

        if (pins.Length == 0 || pins.Any(pin => string.IsNullOrWhiteSpace(pin.Number)))
        {
            throw new DomainException($"The component \"{id}\" needs pins, each with a number.");
        }

        var numbers = pins.Select(pin => pin.Number).ToList();
        if (Repeated(numbers) is { } twice)
        {
            throw new DomainException($"The component \"{id}\" has pin {twice} twice.");
        }

        RequireSamePins(numbers, symbol.Pins.Select(pin => pin.Number), $"The symbol of \"{id}\"");
        if (symbol.Pins.Select(pin => pin.End).Distinct().Count() < pins.Length)
        {
            throw new DomainException($"The symbol of \"{id}\" has two pins in the same place.");
        }

        if (Repeated(footprints.Select(footprint => footprint.Name)) is { } sameName)
        {
            throw new DomainException($"The component \"{id}\" has the footprint \"{sameName}\" twice.");
        }

        foreach (var footprint in footprints)
        {
            var what = $"The footprint \"{footprint.Name}\" of \"{id}\"";
            RequireSamePins(numbers, footprint.Pins.Select(pin => pin.Number), what);
            if (footprint.Body is not { Width: > 0, Height: > 0 })
            {
                throw new DomainException($"{what} needs a body with a width and a height.");
            }
        }

        (Id, Name, Pins, Symbol, Footprints) = (id, name.Trim(), pins, symbol, footprints);
    }

    public bool HasPin(string number) => Pins.Any(pin => pin.Number == number);

    public Footprint Footprint(string name) =>
        Footprints.FirstOrDefault(footprint => footprint.Name == name)
        ?? throw new DomainException(Footprints.Length == 0
            ? $"A {Name} has no footprints: it is never on a board."
            : $"A {Name} has no footprint \"{name}\". It has {string.Join(", ", Footprints.Select(f => f.Name))}.");

    private static void RequireSamePins(List<string> expected, IEnumerable<string> actual, string what)
    {
        var pins = actual.ToList();
        if (expected.Except(pins).FirstOrDefault() is { } missing)
        {
            throw new DomainException($"{what} has no pin {missing}.");
        }

        if (pins.Except(expected).FirstOrDefault() is { } unknown)
        {
            throw new DomainException($"{what} has a pin {unknown} that the component does not have.");
        }

        if (Repeated(pins) is { } twice)
        {
            throw new DomainException($"{what} has pin {twice} twice.");
        }
    }

    private static string? Repeated(IEnumerable<string> values) =>
        values.GroupBy(value => value).FirstOrDefault(group => group.Count() > 1)?.Key;

    [GeneratedRegex("^[a-z0-9][a-z0-9-]*$")]
    private static partial Regex IdPattern();
}
