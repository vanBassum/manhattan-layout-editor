using System.ComponentModel;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Domain.Designs;

namespace Manhattan.Application.Designs;

/// <summary>The schematic as data, in grid steps.</summary>
public sealed record SchematicView(
    DesignStatus Status, IReadOnlyList<SchematicPart> Parts, IReadOnlyList<SchematicWire> Wires, IReadOnlyList<LabelData> Labels)
{
    internal static SchematicView Of(DesignStatus status, Design design)
    {
        var connectivity = design.Connect();
        return new(
            status,
            [.. design.Parts.Values.Select(part => SchematicPart.Of(part, connectivity.Netlist))],
            [
                .. design.Wiring.Wires.Select(wire => new SchematicWire(
                    connectivity.NetOf(wire), [[wire.Start.X, wire.Start.Y], [wire.End.X, wire.End.Y]])),
            ],
            [.. design.Wiring.Labels.Select(LabelData.From)]);
    }
}

public sealed record SchematicPart(
    string Reference,
    string Component,
    string Value,
    int X,
    int Y,
    int Rotation,
    bool Mirrored,
    [property: Description("What the symbol takes up with its pins: [x, y, width, height].")] double[] Area,
    [property: Description("Null when the part is not on the board.")] string? Footprint,
    [property: Description("True when its footprint still has to be chosen. Without a footprint and false: it is off the board on purpose, or never on one.")]
    bool NeedsFootprint,
    IReadOnlyList<SchematicPin> Pins)
{
    internal static SchematicPart Of(Part part, Netlist netlist)
    {
        var names = part.Definition.Pins.ToDictionary(pin => pin.Number, pin => pin.Name);
        var area = part.SymbolArea;
        return new(
            part.Reference,
            part.Definition.Id,
            part.Value,
            part.SymbolPlacement.Position.X,
            part.SymbolPlacement.Position.Y,
            (int)part.SymbolPlacement.Orientation.Rotation,
            part.SymbolPlacement.Orientation.Mirrored,
            Numbers.Of(area),
            part.BoardPlacement?.Footprint.Name,
            part.NeedsFootprint,
            [
                .. part.PinEnds.Select(pin => new SchematicPin(
                    pin.Pin.Number,
                    names[pin.Pin.Number],
                    pin.End.X,
                    pin.End.Y,
                    netlist.NetOf(pin.Pin),
                    part.NoConnects.Contains(pin.Pin.Number) ? true : null)),
            ]);
    }
}

public sealed record SchematicPin(
    string Number,
    string? Name,
    [property: Description("Where a wire connects.")] int X,
    int Y,
    [property: Description("Null when the pin is connected to nothing.")] string? Net,
    [property: Description("True when it is left unconnected on purpose.")] bool? NoConnect);

public sealed record SchematicWire(string? Net, int[][] Points);
