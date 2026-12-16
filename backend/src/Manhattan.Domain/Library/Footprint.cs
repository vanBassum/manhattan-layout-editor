using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Library;

/// <summary>
/// A package a component comes in, in mm around its own origin. It has no pads: every lead leaves the body at a fixed
/// point and is bent to the copper it belongs on.
/// </summary>
/// <param name="LeadLength">How far an unbent lead sticks out of the body.</param>
/// <param name="MaxLeadLength">How far a lead can reach.</param>
public sealed record Footprint(
    string Name,
    PackageShape Shape,
    Rect Body,
    ImmutableArray<FootprintPin> Pins,
    double LeadLength,
    double MaxLeadLength)
{
    public FootprintPin Pin(string number) => Pins.First(pin => pin.Number == number);

    /// <summary>Where a lead ends when nobody bends it.</summary>
    public Point UnbentEnd(FootprintPin pin)
    {
        var step = pin.Outward.Step();
        return pin.Exit + new Point(step.X * LeadLength, step.Y * LeadLength);
    }
}

/// <summary>Where a lead leaves the body, and which way.</summary>
public sealed record FootprintPin(string Number, Point Exit, Direction Outward);

/// <summary>What a package looks like from above.</summary>
public enum PackageShape
{
    Axial,
    Can,
    Box,
    Chip,
    To92,
    PowerTab,
    Trimmer,
    Dip,
    Row,
}
