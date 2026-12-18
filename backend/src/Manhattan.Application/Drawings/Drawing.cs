using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Drawings;

/// <summary>
/// A picture as a list of what is in it, the back first. How a design looks is decided here once; what shows it only
/// has to draw lines, circles and texts.
/// </summary>
/// <param name="Bounds">The space it takes, in the units of its points.</param>
public sealed record Drawing(Rect Bounds, ImmutableArray<DrawingItem> Items)
{
    /// <summary>The items with some room around them.</summary>
    public static Drawing Of(ImmutableArray<DrawingItem> items) =>
        new(Rect.Around(items.SelectMany(item => item.Extent))?.Inflate(1.5) ?? new Rect(0, 0, 20, 12), items);
}

public abstract record DrawingItem
{
    /// <summary>The reference of the part it belongs to.</summary>
    public string? Part { get; init; }

    /// <summary>The net it is on.</summary>
    public string? Net { get; init; }

    /// <summary>The stretch of wire it shows, by its place in the list of what was measured.</summary>
    public int? Stretch { get; init; }

    /// <summary>The layer that shows or hides it. What has none always shows.</summary>
    public Layer? Layer { get; init; }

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
    /// <summary>
    /// For a text that stays equally large on the screen when somebody looks closer, so that it takes ever less of the
    /// drawing: the largest size at which it covers nothing. Where it would be larger, it is left out.
    /// </summary>
    public double? FitsUpTo { get; init; }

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

internal static class DrawingItems
{
    /// <summary>Says of all items what part or net they show.</summary>
    public static IEnumerable<DrawingItem> Showing(this IEnumerable<DrawingItem> items, string? part = null, string? net = null) =>
        items.Select(item => item with { Part = part ?? item.Part, Net = net ?? item.Net });

    public static IEnumerable<DrawingItem> On(this IEnumerable<DrawingItem> items, Layer layer) =>
        items.Select(item => item with { Layer = layer });
}

/// <summary>What can be shown or hidden in a drawing as a whole.</summary>
public enum Layer
{
    Copper,
    Components,
    Leads,
    References,
    Values,
    PinNames,
    NetNames,
    Voltages,
    Currents,
    Powers,

    /// <summary>Which parts get more than they can take.</summary>
    Limits,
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
    Voltage,
    Current,
    Power,

    /// <summary>Something to look at that is no mistake in the drawing.</summary>
    Warning,

    /// <summary>The curves of a graph, in the order in which they are given out, as in the viewer.</summary>
    Series1,
    Series2,
    Series3,
    Series4,
    Series5,
    Series6,
    Series7,
    Series8,
}

/// <summary>The colours that a picture is drawn in.</summary>
public enum Theme
{
    Light,
    Dark,
}
