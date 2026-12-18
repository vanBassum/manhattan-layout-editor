using System.Globalization;
using Manhattan.Domain;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Drawings;

public enum DesignSide
{
    Schematic,
    Board,

    /// <summary>The schematic with its operating point in it.</summary>
    Simulation,
}

/// <summary>Turns a drawing into a picture.</summary>
public interface IDrawingRenderer
{
    /// <param name="scale">How many pixels one unit of the drawing is.</param>
    /// <returns>A PNG.</returns>
    byte[] RenderPng(Drawing drawing, double scale, Theme theme = Theme.Light);
}

/// <summary>A drawing with a grid and the coordinates along its edges, to find back in the data what is in the picture.</summary>
internal static class Screenshot
{
    private const double MaxPixels = 1568;
    private const double MaxScale = 44;
    private const double RulerPixels = 34;
    private const double RulerTextPixels = 14;
    private const double MaxReadingPixels = 16;

    /// <param name="region">What to show; left out: everything.</param>
    public static (Drawing Drawing, double Scale) Compose(Drawing drawing, Rect? region)
    {
        if (region is { } asked && !(asked is { Width: > 0, Height: > 0 } && double.IsFinite(asked.X + asked.Y + asked.Right + asked.Bottom)))
        {
            throw new DomainException("The region to show needs a width and a height above 0.");
        }

        var shown = region ?? drawing.Bounds;
        var scale = (MaxPixels - RulerPixels) / Math.Max(shown.Width, shown.Height);
        if (region is null)
        {
            // A small design does not need a big picture. Who asks for a region wants to look closer.
            scale = Math.Min(MaxScale, scale);
        }

        var ruler = RulerPixels / scale;
        var bounds = new Rect(shown.X - ruler, shown.Y - ruler, shown.Width + ruler, shown.Height + ruler);

        // A coordinate about every hundred pixels, and a line halfway.
        var step = RoundStep(90 / scale);
        var textSize = RulerTextPixels / scale;
        var line = 1 / scale;
        return (
            new(
                bounds,
                [
                    .. Marks(shown.X, shown.Right, step / 2.0).Select(x => GridLine(new(x, shown.Y), new(x, shown.Bottom), line)),
                    .. Marks(shown.Y, shown.Bottom, step / 2.0).Select(y => GridLine(new(shown.X, y), new(shown.Right, y), line)),
                    .. drawing.Items.Select(item => AtScale(item, scale)).OfType<DrawingItem>(),
                    Band(bounds with { Height = ruler }),
                    Band(bounds with { Width = ruler }),
                    .. Marks(shown.X, shown.Right, step).Select(x => new TextItem(
                        new(x, shown.Y - (ruler * 0.35)), Number(x), textSize, Ink.RulerText, TextAnchor.Middle)),
                    .. Marks(shown.Y, shown.Bottom, step).Select(y => new TextItem(
                        new(shown.X - (ruler * 0.15), y + (textSize * 0.36)), Number(y), textSize, Ink.RulerText, TextAnchor.End)),
                ]),
            scale);
    }

    /// <summary>Null when there is no room for it at this scale.</summary>
    private static DrawingItem? AtScale(DrawingItem item, double scale)
    {
        if (item is not TextItem { FitsUpTo: { } fitsUpTo } text)
        {
            return item;
        }

        var size = Math.Min(text.Size, MaxReadingPixels / scale);
        return size <= fitsUpTo ? text with { Size = size } : null;
    }

    /// <summary>The first of 1, 2, 5, 10, 20, 50, ... that is large enough.</summary>
    private static double RoundStep(double atLeast)
    {
        var tens = Math.Pow(10, Math.Max(0, Math.Floor(Math.Log10(atLeast))));
        return new[] { 1, 2, 5, 10 }.Select(factor => factor * tens).First(step => step >= atLeast);
    }

    private static IEnumerable<double> Marks(double from, double to, double step)
    {
        for (var k = Math.Ceiling(from / step); k * step <= to; k++)
        {
            yield return (k * step) + 0.0; // never -0
        }
    }

    private static PathItem GridLine(Point from, Point to, double width) =>
        new([[from, to]]) { Stroke = Ink.Grid, StrokeWidth = width };

    private static PathItem Band(Rect rect) => new([[.. rect.Corners]], Closed: true) { Fill = Ink.Ruler };

    private static string Number(double value) => value.ToString(CultureInfo.InvariantCulture);
}
