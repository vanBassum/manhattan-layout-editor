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

    public Behavior Behavior { get; }

    public ComponentDefinition(
        string id,
        string name,
        ImmutableArray<PinDefinition> pins,
        Symbol symbol,
        ImmutableArray<Footprint> footprints,
        Behavior behavior = Behavior.Unknown)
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

        if (!HasPinsFor(behavior, pins))
        {
            throw new DomainException(behavior switch
            {
                Behavior.Npn or Behavior.Pnp => $"The component \"{id}\" needs three pins named C, B and E to be a transistor.",
                Behavior.Diode => $"The component \"{id}\" needs two pins named A and K to be a diode.",
                Behavior.Trimmer => $"The component \"{id}\" needs three pins, one of them named W, to be a trimmer.",
                _ => $"The component \"{id}\" needs two pins for what it does.",
            });
        }

        (Id, Name, Pins, Symbol, Footprints, Behavior) = (id, name.Trim(), pins, symbol, footprints, behavior);
    }

    /// <summary>Whether it matters which way around a voltage is on it, as it has a plus and a minus.</summary>
    internal bool IsPolarized => Pins.Any(pin => pin.Name == "+") && Pins.Any(pin => pin.Name == "-");

    public bool HasPin(string number) => Pins.Any(pin => pin.Number == number);

    public Footprint Footprint(string name) =>
        Footprints.FirstOrDefault(footprint => footprint.Name == name)
        ?? throw new DomainException(Footprints.Length == 0
            ? $"A {Name} has no footprints: it is never on a board."
            : $"A {Name} has no footprint \"{name}\". It has {string.Join(", ", Footprints.Select(f => f.Name))}.");

    /// <summary>The footprint that needs no choice. Null when there are more, or none.</summary>
    internal Footprint? OnlyFootprint => Footprints.Length == 1 ? Footprints[0] : null;

    /// <summary>The number of the pin with this name.</summary>
    internal string PinCalled(string name) => Pins.First(pin => pin.Name == name).Number;

    private static bool HasPinsFor(Behavior behavior, ImmutableArray<PinDefinition> pins)
    {
        bool AreCalled(params string[] names) =>
            pins.Length == names.Length && names.All(name => pins.Any(pin => pin.Name == name));
        return behavior switch
        {
            Behavior.Unknown or Behavior.None => true,
            Behavior.Npn or Behavior.Pnp => AreCalled("C", "B", "E"),
            Behavior.Diode => AreCalled("A", "K"),
            Behavior.Trimmer => pins.Length == 3 && pins.Count(pin => pin.Name == "W") == 1,
            _ => pins.Length == 2,
        };
    }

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
