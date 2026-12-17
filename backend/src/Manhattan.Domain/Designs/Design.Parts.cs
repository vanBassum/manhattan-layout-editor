using System.Collections.Immutable;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Designs;

public sealed partial record Design
{
    private const double PartGap = 3;
    private const double SymbolGap = 2;
    private const double SymbolRowWidth = 40;

    /// <summary>
    /// Adds a part to the schematic, and to the board unless its component has no footprints. Its nets reach the board with
    /// the next <see cref="UpdateBoard"/>.
    /// </summary>
    public Design AddPart(NewPart newPart)
    {
        RequireNewReference(newPart.Reference);
        var definition = FindDefinition(newPart.Definition);
        var position = newPart.Position ?? FreeSymbolSpot(definition.Symbol, newPart.Orientation);
        var part = new Part(newPart.Reference, definition, new(position, newPart.Orientation)) { Value = newPart.Value.Trim() };
        foreach (var number in newPart.Nets.Keys)
        {
            part.RequirePin(number);
        }

        var labels = definition.Symbol.Pins
            .Where(pin => newPart.Nets.ContainsKey(pin.Number))
            .Select(pin => NetLabel.OnPin(
                part.SymbolPlacement.ToSchematic(pin.End), part.SymbolPlacement.Orientation.Apply(pin.Outward), newPart.Nets[pin.Number]));
        var footprint = newPart.Footprint is { } name ? definition.Footprint(name) : definition.Footprints.FirstOrDefault();
        return this with
        {
            Library = Library.SetItem(definition.Id, definition),
            Parts = Parts.Add(part.Reference, part with { BoardPlacement = Mount(footprint) }),
            Wiring = Wiring with { Labels = Wiring.Labels.AddRange(labels) },
        };
    }

    /// <summary>
    /// Removes parts. Wires stay; a label that was only on a pin of these parts goes. A net without pins leaves the board
    /// with its copper.
    /// </summary>
    public Design RemoveParts(IEnumerable<string> references)
    {
        var removed = references.Select(Part).ToList();
        var design = this with { Parts = Parts.RemoveRange(removed.Select(part => part.Reference)) };
        var pinEnds = removed.SelectMany(part => part.PinEnds).Select(pin => pin.End).ToHashSet();
        var labels = Wiring.Labels.RemoveRange(
            design.Connect().LooseLabels.Where(label => pinEnds.Contains(label.Position)));
        return (design with { Wiring = Wiring with { Labels = labels } }).WithoutMissingPins().WithoutMissingTrimmers();
    }

    public Design RenamePart(string reference, string newReference)
    {
        var part = Part(reference);
        if (newReference == reference)
        {
            return this;
        }

        var others = this with { Parts = Parts.Remove(reference) };
        others.RequireNewReference(newReference);
        return others.With(part.Rename(newReference)) with
        {
            Board = Board.RenamePart(reference, newReference),
            Bench = Bench.RenamePart(reference, newReference),
        };
    }

    public Design SetValue(string reference, string value) => With(Part(reference) with { Value = value.Trim() });

    /// <summary>Marks exactly these pins of a part as left unconnected on purpose.</summary>
    public Design SetNoConnects(string reference, IEnumerable<string> pinNumbers)
    {
        var part = Part(reference);
        var pins = part.NoConnects.Clear().Union(pinNumbers);
        foreach (var pin in pins)
        {
            part.RequirePin(pin);
        }

        return With(part with { NoConnects = pins });
    }

    /// <summary>
    /// Builds parts in another package, with unbent leads. Without a name they leave the board and are only in the schematic.
    /// </summary>
    public Design SetFootprint(IEnumerable<string> references, string? footprintName)
    {
        var design = this;
        foreach (var part in references.Select(Part))
        {
            var footprint = footprintName is null ? null : part.Definition.Footprint(footprintName);
            design = design.With(part with
            {
                BoardPlacement = footprint is not null && part.BoardPlacement is { } placement
                    ? new(footprint, placement.Position, placement.Rotation)
                    : design.Mount(footprint),
                IsKeptOffBoard = footprint is null,
            });
        }

        return design.WithoutMissingPins();
    }

    /// <summary>Adds a component to the design's library, or changes it there and in every part that is one.</summary>
    public Design SaveDefinition(ComponentDefinition definition)
    {
        var design = this with { Library = Library.SetItem(definition.Id, definition) };
        return design.UseDefinition(Parts.Values.Where(part => part.Definition.Id == definition.Id), definition);
    }

    /// <summary>Makes parts another kind of component. Symbols stay in their place; the wires do not move.</summary>
    public Design AssignDefinition(IEnumerable<string> references, string definitionId)
    {
        var definition = FindDefinition(definitionId);
        var design = this with { Library = Library.SetItem(definition.Id, definition) };
        return design.UseDefinition(references.Select(Part), definition);
    }

    private Design UseDefinition(IEnumerable<Part> parts, ComponentDefinition definition) =>
        parts.Aggregate(this, (design, part) => design.With(part.WithDefinition(definition)))
            .WithoutMissingPins().WithoutMissingTrimmers();

    private Design WithoutMissingTrimmers() => this with { Bench = Bench.WhereTrimmers(IsTrimmer) };

    private ComponentDefinition FindDefinition(string id) =>
        Library.GetValueOrDefault(id) ?? BuiltInLibrary.Find(id)
        ?? throw new DomainException($"There is no component \"{id}\" in this design or in the built-in library.");

    private void RequireNewReference(string reference)
    {
        if (Parts.Keys.FirstOrDefault(known => known.Equals(reference, StringComparison.OrdinalIgnoreCase)) is { } taken)
        {
            throw new DomainException($"There already is a part \"{taken}\".");
        }
    }

    /// <summary>The footprint in a free spot on the board.</summary>
    private BoardPlacement? Mount(Footprint? footprint)
    {
        if (footprint is null)
        {
            return null;
        }

        var occupied = Parts.Values.Select(part => part.BoardPlacement?.Bounds).OfType<Rect>()
            .Concat(Board.Islands.Values.SelectMany(island => island.Rects))
            .ToList();
        var bounds = new BoardPlacement(footprint, default).Bounds;
        var spot = FreeSpot.Find(occupied, bounds.Width, bounds.Height, PartGap, Board.RowWidth);
        return new(footprint, spot - new Point(bounds.X, bounds.Y));
    }

    private GridPoint FreeSymbolSpot(Symbol symbol, Orientation orientation)
    {
        var occupied = Parts.Values
            .Select(part => Bounds(part.Definition.Symbol, part.SymbolPlacement))
            .Concat(Wiring.Wires.Select(wire => Rect.Around([wire.Start, wire.End])!.Value.Inflate(0.5)))
            .Concat(Wiring.Labels.Select(label => Rect.Around([label.Position])!.Value.Inflate(1)))
            .ToList();
        var bounds = Bounds(symbol, new(default, orientation));
        var spot = FreeSpot.Find(occupied, bounds.Width, bounds.Height, SymbolGap, SymbolRowWidth);
        return new((int)Math.Ceiling(spot.X - bounds.X), (int)Math.Ceiling(spot.Y - bounds.Y));

        static Rect Bounds(Symbol symbol, SymbolPlacement placement) => Rect.Around(
            [.. symbol.Pins.Select(pin => (Point)placement.ToSchematic(pin.End)), placement.Position + symbol.TextPosition])!.Value;
    }
}
