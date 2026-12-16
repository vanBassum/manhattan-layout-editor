using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Library;

/// <summary>
/// Footprints of the usual packages, from their sizes in mm. The pins are given by their numbers, in the order
/// in which the package has its leads.
/// </summary>
public static class FootprintTemplates
{
    private const double Pitch = 2.54;

    /// <summary>A body with a lead out of both ends, such as a resistor, with its holes this far apart.</summary>
    public static Footprint Axial(string name, IReadOnlyList<string> pins, double length, double width, double holeSpacing) =>
        new(name, PackageShape.Axial, Centered(length, width), EndLeads(pins, length),
            LeadLength: Math.Max(1, (holeSpacing - length) / 2), MaxLeadLength: 25);

    /// <summary>A standing round body, such as an electrolytic capacitor.</summary>
    public static Footprint Can(string name, IReadOnlyList<string> pins, double diameter, double pitch) =>
        new(name, PackageShape.Can, Centered(diameter, diameter), EndLeads(pins, pitch), LeadLength: Pitch, MaxLeadLength: 15);

    /// <summary>A standing block, such as a film capacitor.</summary>
    public static Footprint Box(string name, IReadOnlyList<string> pins, double length, double width, double pitch) =>
        new(name, PackageShape.Box, Centered(length, width), EndLeads(pins, pitch), LeadLength: Pitch, MaxLeadLength: 15);

    /// <summary>A chip with a contact at both ends, soldered across the cut between two islands.</summary>
    public static Footprint Chip(string name, IReadOnlyList<string> pins, double length, double width) =>
        new(name, PackageShape.Chip, Centered(length, width), EndLeads(pins, length), LeadLength: 0, MaxLeadLength: 0.5);

    /// <summary>The first two pins on one side, the third on the other.</summary>
    public static Footprint Sot23(string name, IReadOnlyList<string> pins) =>
        new(name, PackageShape.Chip, Centered(2.9, 1.3),
            [
                new(pins[0], new(-0.95, 0.65), Direction.Down),
                new(pins[1], new(0.95, 0.65), Direction.Down),
                new(pins[2], new(0, -0.65), Direction.Up),
            ],
            LeadLength: 0.55, MaxLeadLength: 0.75);

    /// <summary>The leads leave a TO-92 in a row under its round part, 0.4 of its depth behind the flat face.</summary>
    public static Footprint To92(string name, IReadOnlyList<string> pins) =>
        new(name, PackageShape.To92, new(-2.45, -0.6 * 3.7, 4.9, 3.7), RowLeads(pins, 1.27), LeadLength: Pitch, MaxLeadLength: 14);

    /// <summary>A flat power package with a row of leads out of its bottom edge, such as a TO-126 or TO-220.</summary>
    public static Footprint PowerTab(string name, IReadOnlyList<string> pins, double width, double depth, double pitch) =>
        new(name, PackageShape.PowerTab, new(-width / 2, -depth, width, depth), RowLeads(pins, pitch),
            LeadLength: Pitch, MaxLeadLength: 15);

    /// <summary>A standing multiturn trimmer (3296W), with its leads underneath.</summary>
    public static Footprint Trimmer(string name, IReadOnlyList<string> pins) =>
        new(name, PackageShape.Trimmer, Centered(9.5, 4.8), RowLeads(pins, Pitch), LeadLength: Pitch, MaxLeadLength: 4);

    /// <summary>Two rows of leads, numbered counter-clockwise from the top left.</summary>
    public static Footprint Dip(string name, IReadOnlyList<string> pins)
    {
        const double width = 5.6;
        var perSide = pins.Count / 2;
        var top = -(perSide - 1) * Pitch / 2;
        return new(name, PackageShape.Dip, new(-width / 2, top - 1.2, width, ((perSide - 1) * Pitch) + 2.4),
            [
                .. pins.Select((pin, k) => k < perSide
                    ? new FootprintPin(pin, new(-width / 2, top + (k * Pitch)), Direction.Left)
                    : new FootprintPin(pin, new(width / 2, top + ((pins.Count - 1 - k) * Pitch)), Direction.Right)),
            ],
            LeadLength: 1, MaxLeadLength: 3.5);
    }

    /// <summary>One row of leads, such as a pin header.</summary>
    public static Footprint Row(string name, IReadOnlyList<string> pins)
    {
        var length = ((pins.Count - 1) * Pitch) + 2.4;
        return new(name, PackageShape.Row, new(-length / 2, -2.8, length, 2.8), RowLeads(pins, Pitch),
            LeadLength: Pitch, MaxLeadLength: 5);
    }

    private static Rect Centered(double width, double height) => new(-width / 2, -height / 2, width, height);

    private static ImmutableArray<FootprintPin> EndLeads(IReadOnlyList<string> pins, double distance) =>
        [new(pins[0], new(-distance / 2, 0), Direction.Left), new(pins[1], new(distance / 2, 0), Direction.Right)];

    private static ImmutableArray<FootprintPin> RowLeads(IReadOnlyList<string> pins, double pitch) =>
        [.. pins.Select((pin, k) => new FootprintPin(pin, new((k - ((pins.Count - 1) / 2.0)) * pitch, 0), Direction.Down))];
}
