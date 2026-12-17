using System.Collections.Immutable;
using System.Text.RegularExpressions;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Designs;

/// <summary>One component of a design, with its place in the schematic and on the board.</summary>
public sealed partial record Part
{
    /// <summary>Its name in the design, such as "R1".</summary>
    public string Reference { get; }

    public ComponentDefinition Definition { get; private init; }

    public string Value { get; internal init; } = "";

    public SymbolPlacement SymbolPlacement { get; internal init; }

    /// <summary>Null for a part that is not on the board: on purpose, or because it <see cref="NeedsFootprint"/>.</summary>
    public BoardPlacement? BoardPlacement { get; internal init; }

    /// <summary>Whether somebody decided that it is only in the schematic, such as the load.</summary>
    public bool IsKeptOffBoard { get; internal init; }

    /// <summary>Whether nobody chose its footprint yet, so it is missing on the board.</summary>
    public bool NeedsFootprint => BoardPlacement is null && !IsKeptOffBoard && !Definition.Footprints.IsEmpty;

    /// <summary>The numbers of the pins that are left unconnected on purpose.</summary>
    public ImmutableSortedSet<string> NoConnects { get; internal init; } = ImmutableSortedSet.Create<string>(NaturalOrder.Comparer);

    /// <summary>The name of the limits that somebody chose for it. Null leaves it to its value and package.</summary>
    public string? ChosenLimits { get; internal init; }

    internal Part(string reference, ComponentDefinition definition, SymbolPlacement symbolPlacement)
    {
        if (!ReferencePattern().IsMatch(reference))
        {
            throw new DomainException(
                $"\"{reference}\" is no reference: start with letters, such as \"R1\", and use only letters, digits, - and _.");
        }

        (Reference, Definition, SymbolPlacement) = (reference, definition, symbolPlacement);
    }

    /// <summary>A part as it was saved. Refused when it has settings for pins or a package that its component lacks.</summary>
    public static Part Restore(
        string reference,
        ComponentDefinition definition,
        string value,
        SymbolPlacement symbolPlacement,
        BoardPlacement? boardPlacement,
        bool isKeptOffBoard,
        IEnumerable<string> noConnects,
        string? chosenLimits)
    {
        if (isKeptOffBoard && boardPlacement is not null)
        {
            throw new DomainException($"{reference} is kept off the board, and has a place on it.");
        }

        var part = new Part(reference, definition, symbolPlacement)
        {
            Value = value,
            BoardPlacement = boardPlacement,
            IsKeptOffBoard = isKeptOffBoard,
            ChosenLimits = chosenLimits,
        };
        part = part with { NoConnects = part.NoConnects.Union(noConnects) };
        foreach (var pin in part.NoConnects.Concat(boardPlacement?.BentLeads.Keys ?? []))
        {
            part.RequirePin(pin);
        }

        return boardPlacement is null || definition.Footprints.Contains(boardPlacement.Footprint)
            ? part
            : throw new DomainException($"{reference} is in a package that its component does not come in.");
    }

    public IEnumerable<PinId> Pins => Definition.Pins.Select(pin => new PinId(Reference, pin.Number));

    /// <summary>Where a wire connects to each pin in the schematic.</summary>
    public IEnumerable<(PinId Pin, GridPoint End)> PinEnds =>
        Definition.Symbol.Pins.Select(pin => (new PinId(Reference, pin.Number), SymbolPlacement.ToSchematic(pin.End)));

    /// <summary>What the symbol takes up in the schematic, with its pins and without its text.</summary>
    public Rect SymbolArea => Definition.Symbol.Area(SymbolPlacement);

    internal Part Rename(string reference) => new(reference, Definition, SymbolPlacement)
    {
        Value = Value,
        BoardPlacement = BoardPlacement,
        IsKeptOffBoard = IsKeptOffBoard,
        NoConnects = NoConnects,
        ChosenLimits = ChosenLimits,
    };

    /// <summary>
    /// The same part as another kind of component. It keeps its package when that kind also comes in it. Else it gets the
    /// only one there is, with its leads unbent, or leaves the board until somebody chooses.
    /// </summary>
    internal Part WithDefinition(ComponentDefinition definition)
    {
        var placement = BoardPlacement;
        if (placement is not null)
        {
            var footprint = definition.Footprints.FirstOrDefault(f => f.Name == placement.Footprint.Name);
            placement = footprint is not null
                ? placement with
                {
                    Footprint = footprint,
                    BentLeads = placement.BentLeads.RemoveRange(placement.BentLeads.Keys.Where(pin => !definition.HasPin(pin))),
                }
                : definition.OnlyFootprint is { } only
                    ? new BoardPlacement(only, placement.Position, placement.Rotation)
                    : null;
        }

        return this with
        {
            Definition = definition,
            BoardPlacement = placement,
            NoConnects = NoConnects.Except(NoConnects.Where(pin => !definition.HasPin(pin))),
        };
    }

    internal void RequirePin(string number)
    {
        if (!Definition.HasPin(number))
        {
            throw new DomainException(
                $"{Reference} has no pin {number}. It has {string.Join(", ", Definition.Pins.Select(pin => pin.Number))}.");
        }
    }

    [GeneratedRegex("^[A-Za-z]+[A-Za-z0-9_-]*$")]
    private static partial Regex ReferencePattern();
}
