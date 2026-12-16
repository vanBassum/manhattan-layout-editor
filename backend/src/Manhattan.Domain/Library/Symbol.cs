using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Library;

/// <summary>
/// How a component is drawn in the schematic, around its own origin and in steps of the schematic's grid.
/// </summary>
/// <param name="TextPosition">Where the reference and value start, top left.</param>
public sealed record Symbol(
    ImmutableArray<SymbolPin> Pins, ImmutableArray<SymbolGraphic> Graphics, Point TextPosition);

/// <summary>Where a wire connects to a pin, and the way the wire leaves the symbol.</summary>
public sealed record SymbolPin(string Number, GridPoint End, Direction Outward);

public abstract record SymbolGraphic;

public sealed record SymbolLine(params ImmutableArray<Point> Points) : SymbolGraphic;

public sealed record SymbolPolygon(Fill Fill, params ImmutableArray<Point> Points) : SymbolGraphic;

public sealed record SymbolRect(Rect Area, Fill Fill) : SymbolGraphic;

public sealed record SymbolCircle(Point Center, double Radius, Fill Fill) : SymbolGraphic;

public sealed record SymbolText(Point Position, string Text, TextAnchor Anchor) : SymbolGraphic;

public enum Fill
{
    /// <summary>Only the outline.</summary>
    None,

    /// <summary>In the colour of the lines.</summary>
    Solid,

    /// <summary>In the colour of the background, hiding what is behind it.</summary>
    Open,

    /// <summary>In the colour of a component's body.</summary>
    Body,
}

public enum TextAnchor
{
    Start,
    Middle,
    End,
}
