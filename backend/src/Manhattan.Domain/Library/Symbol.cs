using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Library;

/// <summary>
/// How a component is drawn in the schematic, around its own origin and in steps of the schematic's grid.
/// </summary>
/// <param name="TextPosition">Where the reference and value start, top left.</param>
public sealed record Symbol(
    ImmutableArray<SymbolPin> Pins, ImmutableArray<SymbolGraphic> Graphics, Point TextPosition)
{
    /// <summary>A box between the pins, with the name of every pin inside, for a component without a symbol of its own.</summary>
    public static Symbol Box(ImmutableArray<SymbolPin> pins, Func<string, string> nameOfPin) =>
        SymbolTemplates.Box(pins, nameOfPin);

    /// <summary>What it takes up in the schematic, without its texts.</summary>
    public Rect Area(SymbolPlacement placement) => Rect.Around(
        Pins.Select(pin => (Point)pin.End)
            .Concat(Graphics.SelectMany(graphic => graphic.Extent))
            .Select(point => placement.Position + placement.Orientation.Apply(point)))!.Value;
}

/// <summary>Where a wire connects to a pin, and the way the wire leaves the symbol.</summary>
public sealed record SymbolPin(string Number, GridPoint End, Direction Outward);

public abstract record SymbolGraphic
{
    /// <summary>Points that everything of it lies between. None for a text: its size depends on the font.</summary>
    internal virtual IEnumerable<Point> Extent => [];
}

public sealed record SymbolLine(params ImmutableArray<Point> Points) : SymbolGraphic
{
    internal override IEnumerable<Point> Extent => Points;
}

public sealed record SymbolPolygon(Fill Fill, params ImmutableArray<Point> Points) : SymbolGraphic
{
    internal override IEnumerable<Point> Extent => Points;
}

public sealed record SymbolRect(Rect Area, Fill Fill) : SymbolGraphic
{
    internal override IEnumerable<Point> Extent => Area.Corners;
}

public sealed record SymbolCircle(Point Center, double Radius, Fill Fill) : SymbolGraphic
{
    internal override IEnumerable<Point> Extent =>
        new Rect(Center.X - Radius, Center.Y - Radius, 2 * Radius, 2 * Radius).Corners;
}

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
