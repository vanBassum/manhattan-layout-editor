using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Drawings;

/// <summary>
/// A picture as a list of what is in it, the back first. How a design looks is decided here once; what shows it only
/// has to draw lines, circles and texts.
/// </summary>
/// <param name="Bounds">The space it takes, in the units of its points.</param>
public sealed record Drawing(Rect Bounds, ImmutableArray<DrawingItem> Items);

public abstract record DrawingItem
{
    /// <summary>Corners of the space it takes.</summary>
    internal abstract IEnumerable<Point> Extent { get; }
}

/// <summary>Lines through points. Several lines in one item are filled together, so that one inside another is a hole.</summary>
public sealed record PathItem(ImmutableArray<ImmutableArray<Point>> Lines, bool Closed = false) : DrawingItem
{
    public Ink? Fill { get; init; }

    public Ink? Stroke { get; init; }

    public double StrokeWidth { get; init; }

    internal override IEnumerable<Point> Extent => Lines.SelectMany(line => line);
}

public sealed record CircleItem(Point Center, double Radius) : DrawingItem
{
    public Ink? Fill { get; init; }

    public Ink? Stroke { get; init; }

    public double StrokeWidth { get; init; }

    internal override IEnumerable<Point> Extent =>
        new Rect(Center.X - Radius, Center.Y - Radius, 2 * Radius, 2 * Radius).Corners;
}

/// <param name="Position">The start, middle or end of the text, on its baseline.</param>
public sealed record TextItem(Point Position, string Text, double Size, Ink Ink, TextAnchor Anchor = TextAnchor.Start) : DrawingItem
{
    /// <summary>The width depends on the font; this is about right, and enough to keep room for it.</summary>
    public static double WidthOf(string text, double size) => text.Length * size * 0.62;

    internal override IEnumerable<Point> Extent
    {
        get
        {
            var width = WidthOf(Text, Size);
            var left = Position.X - (Anchor switch { TextAnchor.Start => 0, TextAnchor.Middle => width / 2, _ => width });
            return new Rect(left, Position.Y - Size, width, Size * 1.2).Corners;
        }
    }
}

/// <summary>What a colour stands for. Which colour that is, is up to what shows the drawing.</summary>
public enum Ink
{
    Background,
    Grid,
    Ruler,
    RulerText,
    Text,
    MutedText,
    Symbol,
    SymbolBody,
    Wire,
    NetName,
    Copper,
    PlaneCopper,
    CopperText,
    Lead,
    LightBody,
    DarkBody,
    BlueBody,
    Metal,
    BodyText,
    Good,
    Problem,
    Unused,
}
