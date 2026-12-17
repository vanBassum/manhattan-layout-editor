using System.ComponentModel;
using System.Text.Json.Serialization;
using Manhattan.Application.Drawings;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Designs;

/// <summary>A <see cref="Drawing"/> for who draws it somewhere else. The units are grid steps for a schematic and mm for a board.</summary>
/// <param name="Bounds">The space it takes: [x, y, width, height].</param>
/// <param name="Items">What to draw, the back first.</param>
public sealed record DrawingView(double[] Bounds, IReadOnlyList<DrawnItem> Items)
{
    internal static DrawingView Of(Drawing drawing) =>
        new(Numbers.Of(drawing.Bounds), [.. drawing.Items.Select(DrawnItem.Of)]);
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(DrawnPath), "path")]
[JsonDerivedType(typeof(DrawnCircle), "circle")]
[JsonDerivedType(typeof(DrawnText), "text")]
public abstract record DrawnItem(
    [property: Description("The reference of the part it belongs to.")] string? Part,
    [property: Description("The net it is on.")] string? Net,
    [property: Description("The stretch of wire it shows, by its place in the list of stretches. Only in a measurement.")] int? Stretch,
    [property: Description("The layer that shows or hides it; what has none always shows.")] Layer? Layer)
{
    internal static DrawnItem Of(DrawingItem item) => item switch
    {
        PathItem path => new DrawnPath(
            path.Part,
            path.Net,
            path.Stretch,
            path.Layer,
            [.. path.Lines.Select(line => line.Select(Short).ToArray())],
            path.Closed,
            path.Fill,
            path.Stroke,
            path.StrokeWidth),
        CircleItem circle => new DrawnCircle(
            circle.Part, circle.Net, circle.Stretch, circle.Layer, Short(circle.Center), circle.Radius, circle.Fill, circle.Stroke, circle.StrokeWidth),
        TextItem text => new DrawnText(
            text.Part, text.Net, text.Stretch, text.Layer, Short(text.Position), text.Text, text.Size, text.FitsUpTo, text.Ink, text.Anchor),
        _ => throw new ArgumentOutOfRangeException(nameof(item)),
    };

    /// <summary>A thousandth of a unit is more than a screen shows.</summary>
    private static double[] Short(Point point) => [Math.Round(point.X, 3), Math.Round(point.Y, 3)];
}

/// <param name="Lines">Each a list of points [x, y]. They are filled together: one inside another is a hole.</param>
public sealed record DrawnPath(
    string? Part, string? Net, int? Stretch, Layer? Layer, double[][][] Lines, bool Closed, Ink? Fill, Ink? Stroke, double StrokeWidth)
    : DrawnItem(Part, Net, Stretch, Layer);

public sealed record DrawnCircle(
    string? Part, string? Net, int? Stretch, Layer? Layer, double[] Center, double Radius, Ink? Fill, Ink? Stroke, double StrokeWidth)
    : DrawnItem(Part, Net, Stretch, Layer);

/// <param name="FitsUpTo">Null: it always has its size. Else it can be drawn smaller, and is left out where it would be larger than this.</param>
/// <param name="Position">The start, middle or end of the text, on its baseline.</param>
public sealed record DrawnText(
    string? Part, string? Net, int? Stretch, Layer? Layer, double[] Position, string Text, double Size, double? FitsUpTo, Ink Ink, TextAnchor Anchor)
    : DrawnItem(Part, Net, Stretch, Layer);
