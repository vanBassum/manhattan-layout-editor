using System.Text.Json;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Examples;

/// <summary>
/// An example project of the old editor (editor-v1), rebuilt with the edits of the new domain. The file also has what the
/// old editor made of it: the nets, and where every lead ends.
/// </summary>
internal sealed class Example
{
    private const double OldGrid = 2.54;

    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public Design Design { get; }

    public Expected Expected { get; }

    private Example(OldProject project)
    {
        Expected = project.Expected;
        var design = project.Definitions.Aggregate(
            Design.Empty, (design, entry) => design.SaveDefinition(ToDefinition(entry.Key, entry.Value)));
        var symbols = project.Schematic.Placements.ToDictionary(placement => placement.Ref);
        foreach (var component in project.Components)
        {
            var symbol = symbols[component.Ref];
            design = design.AddPart(new(component.Ref, component.Definition)
            {
                Value = component.Value,
                Footprint = component.ChosenFootprint ?? component.Footprint,
                Position = ToGrid(symbol.X, symbol.Y),
                Orientation = new((Turn)symbol.Rotation, symbol.Mirrored),
            });
        }

        design = design
            .SetWires(project.Schematic.Wires.Select(wire => new Wire(ToGrid(wire.X1, wire.Y1), ToGrid(wire.X2, wire.Y2))))
            .SetLabels(project.Schematic.Labels.Select(label => new NetLabel(ToGrid(label.X, label.Y), label.Name)))
            .UpdateBoard();
        design = project.Islands.Aggregate(design, (design, island) => design.SetIsland(
            new(island.Net, [.. island.Rects.Select(rect => new Rect(rect.X, rect.Y, rect.W, rect.H))])));
        foreach (var placement in project.Placements)
        {
            var position = new Point(placement.X, placement.Y);
            design = design.MovePart(placement.Ref, position, placement.Rotation);
            foreach (var (pin, end) in placement.Leads ?? [])
            {
                design = design.BendLead(new(placement.Ref, pin), position + new Point(end.X, end.Y).Rotate(placement.Rotation));
            }
        }

        Design = design;
    }

    public static Example Load(string name)
    {
        using var file = typeof(Example).Assembly.GetManifestResourceStream(name)!;
        return new(JsonSerializer.Deserialize<OldProject>(file, Options)!);
    }

    private static GridPoint ToGrid(double x, double y) =>
        new((int)Math.Round(x / OldGrid), (int)Math.Round(y / OldGrid));

    private static Direction ToDirection(OldPin pin) => (pin.Dx, pin.Dy) switch
    {
        ( > 0, _) => Direction.Right,
        ( < 0, _) => Direction.Left,
        (_, > 0) => Direction.Down,
        _ => Direction.Up,
    };

    private static ComponentDefinition ToDefinition(string id, OldDefinition old) => new(
        id,
        old.Name,
        [.. old.Pins.Select(pin => new PinDefinition(pin.Number, pin.Name))],
        new([.. old.Symbol.Pins.Select(pin => new SymbolPin(pin.Number, ToGrid(pin.X, pin.Y), ToDirection(pin)))], [], default),
        [
            .. old.Footprints.Select(entry => new Footprint(
                entry.Key,
                PackageShape.Box,
                new(entry.Value.Body.X, entry.Value.Body.Y, entry.Value.Body.W, entry.Value.Body.H),
                [.. entry.Value.Pins.Select(pin => new FootprintPin(pin.Number, new(pin.X, pin.Y), ToDirection(pin)))],
                entry.Value.LeadLength,
                entry.Value.MaxLeadLength)),
        ]);

    private sealed record OldProject(
        Dictionary<string, OldDefinition> Definitions,
        OldComponent[] Components,
        OldIsland[] Islands,
        OldPlacement[] Placements,
        OldSchematic Schematic,
        Expected Expected);

    private sealed record OldDefinition(
        string Name, PinDefinition[] Pins, OldSymbol Symbol, Dictionary<string, OldFootprint> Footprints);

    private sealed record OldSymbol(OldPin[] Pins);

    private sealed record OldPin(string Number, double X, double Y, double Dx, double Dy);

    private sealed record OldFootprint(OldRect Body, OldPin[] Pins, double LeadLength, double MaxLeadLength);

    private sealed record OldRect(double X, double Y, double W, double H);

    private sealed record OldComponent(string Ref, string Value, string Footprint, string? ChosenFootprint, string Definition);

    private sealed record OldIsland(string Net, OldRect[] Rects);

    private sealed record OldPlacement(
        string Ref, double X, double Y, double Rotation, bool Mirrored, Dictionary<string, Point>? Leads);

    private sealed record OldSchematic(OldPlacement[] Placements, OldWire[] Wires, OldLabel[] Labels);

    private sealed record OldWire(double X1, double Y1, double X2, double Y2);

    private sealed record OldLabel(double X, double Y, string Name);
}

/// <summary>What the old editor made of the project. It found no problems in it.</summary>
internal sealed record Expected(Dictionary<string, string[]> Nets, int Junctions, Dictionary<string, ExpectedLead> Leads);

/// <summary>In mm, rounded to two decimals.</summary>
internal sealed record ExpectedLead(double X, double Y, double Length);
