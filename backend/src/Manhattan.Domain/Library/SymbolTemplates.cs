using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Library;

/// <summary>
/// Symbols of the usual components. The pins are given by their numbers; which is which follows KiCad, so pin 1
/// of a diode is its cathode and pin 1 of an electrolytic capacitor its plus.
/// </summary>
internal static class SymbolTemplates
{
    public static Symbol Resistor(string a, string b) => new(
        [new(a, new(-2, 0), Direction.Left), new(b, new(2, 0), Direction.Right)],
        [Line((-2, 0), (-1, 0)), Line((1, 0), (2, 0)), Bar(-1, -0.35, 2, 0.7, Fill.Body)],
        new(-1, -1.65));

    /// <summary>A resistor with a wiper.</summary>
    public static Symbol Trimmer(string a, string wiper, string b)
    {
        var resistor = Resistor(a, b);
        return resistor with
        {
            Pins = resistor.Pins.Insert(1, new(wiper, new(0, 2), Direction.Down)),
            Graphics = [.. resistor.Graphics, Line((0, 2), (0, 0.75)), ArrowHead(new(0, 0.35), new(0, -1))],
        };
    }

    public static Symbol Capacitor(string a, string b) => new(
        [new(a, new(-1, 0), Direction.Left), new(b, new(1, 0), Direction.Right)],
        [
            Line((-1, 0), (-0.2, 0)),
            Line((0.2, 0), (1, 0)),
            Bar(-0.4, -0.75, 0.2, 1.5, Fill.Solid),
            Bar(0.2, -0.75, 0.2, 1.5, Fill.Solid),
        ],
        new(-1, -2.05));

    public static Symbol Electrolytic(string plus, string minus)
    {
        var capacitor = Capacitor(plus, minus);
        return capacitor with
        {
            Graphics =
            [
                .. capacitor.Graphics.SetItem(2, Bar(-0.4, -0.75, 0.2, 1.5, Fill.Open)),
                new SymbolText(new(-0.75, -0.45), "+", TextAnchor.Middle),
            ],
        };
    }

    public static Symbol Inductor(string a, string b) => new(
        [new(a, new(-2, 0), Direction.Left), new(b, new(2, 0), Direction.Right)],
        [Line((-2, 0), (-1, 0)), Line((1, 0), (2, 0)), Winding(-0.75), Winding(-0.25), Winding(0.25), Winding(0.75)],
        new(-1, -1.65));

    /// <summary>Half an ellipse above the line, in straight pieces.</summary>
    private static SymbolLine Winding(double middle)
    {
        const int pieces = 10;
        const double halfWidth = 0.25, height = 0.4;
        return Line([
            .. Enumerable.Range(0, pieces + 1).Select(k => Math.PI * k / pieces)
                .Select(angle => (middle - (halfWidth * Math.Cos(angle)), -height * Math.Sin(angle))),
        ]);
    }

    /// <summary>The cathode on the right, so the current flows from left to right.</summary>
    public static Symbol Diode(string cathode, string anode) => new(
        [new(cathode, new(2, 0), Direction.Right), new(anode, new(-2, 0), Direction.Left)],
        [
            Line((-2, 0), (-0.5, 0)),
            Line((0.5, 0), (2, 0)),
            new SymbolPolygon(Fill.Solid, new(-0.5, -0.5), new(-0.5, 0.5), new(0.5, 0)),
            Bar(0.43, -0.5, 0.14, 1, Fill.Solid),
        ],
        new(-1, -1.65));

    public static Symbol Led(string cathode, string anode)
    {
        var diode = Diode(cathode, anode);
        return diode with
        {
            Graphics =
            [
                .. diode.Graphics,
                Line((-0.1, -0.6), (0.35, -1.05)), ArrowHead(new(0.5, -1.2), new(1, -1)),
                Line((0.3, -0.6), (0.75, -1.05)), ArrowHead(new(0.9, -1.2), new(1, -1)),
            ],
            TextPosition = new(-1, -2.2),
        };
    }

    /// <summary>A circle with an arrow the way its current flows through it: from the first pin to the second.</summary>
    public static Symbol CurrentSource(string from, string to) => new(
        [new(from, new(-2, 0), Direction.Left), new(to, new(2, 0), Direction.Right)],
        [
            Line((-2, 0), (-1, 0)),
            Line((1, 0), (2, 0)),
            new SymbolCircle(default, 1, Fill.None),
            Line((-0.65, 0), (0.25, 0)),
            ArrowHead(new(0.65, 0), new(1, 0)),
        ],
        new(-1, -2.4));

    /// <summary>
    /// The emitter on the side of the supply it comes from: below for an NPN, above for a PNP. Its arrow points out for
    /// an NPN and in for a PNP.
    /// </summary>
    public static Symbol Transistor(string @base, string collector, string emitter, bool pnp)
    {
        var down = pnp ? -1 : 1;
        return new(
            [
                new(@base, new(-2, 0), Direction.Left),
                new(collector, new(1, -2 * down), pnp ? Direction.Down : Direction.Up),
                new(emitter, new(1, 2 * down), pnp ? Direction.Up : Direction.Down),
            ],
            [
                new SymbolCircle(new(0.25, 0), 1.34, Fill.None),
                Line((-2, 0), (-0.5, 0)),
                Bar(-0.6, -0.8, 0.2, 1.6, Fill.Solid),
                Line((-0.5, -0.3 * down), (1, -1 * down), (1, -2 * down)),
                Line((-0.5, 0.3 * down), (1, 1 * down), (1, 2 * down)),
                pnp ? ArrowHead(new(-0.25, -0.43), new(-1, 0.47)) : ArrowHead(new(0.79, 0.9), new(1, 0.47)),
            ],
            new(1.8, -0.55));
    }

    /// <summary>A box with the pins down its left side and then down its right side.</summary>
    public static Symbol Generic(IReadOnlyList<string> numbers)
    {
        var rows = (numbers.Count + 1) / 2;
        var top = -(rows - 1) / 2;
        return Box(
            [
                .. numbers.Select((number, k) => k < rows
                    ? new SymbolPin(number, new(-3, top + k), Direction.Left)
                    : new SymbolPin(number, new(3, top + k - rows), Direction.Right)),
            ],
            number => number);
    }

    /// <summary>A box that every pin sticks out of by one step.</summary>
    public static Symbol Box(ImmutableArray<SymbolPin> pins, Func<string, string> nameOfPin)
    {
        const double minSize = 3;
        var box = Rect.Around(pins.SelectMany(pin =>
        {
            Point root = pin.End - pin.Outward.Step();
            Point along = pin.Outward.Step().X != 0 ? new(0, 1) : new(1, 0);
            return new[] { root - along, root + along };
        })) ?? default;

        // With pins on one side only, the box has no depth of its own.
        var (extraWidth, extraHeight) = (Math.Max(0, minSize - box.Width), Math.Max(0, minSize - box.Height));
        box = new(
            pins.Any(pin => pin.Outward == Direction.Right) ? box.X - extraWidth : box.X,
            pins.Any(pin => pin.Outward == Direction.Down) ? box.Y - extraHeight : box.Y,
            box.Width + extraWidth,
            box.Height + extraHeight);

        return new(
            pins,
            [
                new SymbolRect(box, Fill.Body),
                .. pins.SelectMany(pin =>
                {
                    Point root = pin.End - pin.Outward.Step();
                    var (position, anchor) = pin.Outward switch
                    {
                        Direction.Left => (root + new Point(0.2, 0.2), TextAnchor.Start),
                        Direction.Right => (root + new Point(-0.2, 0.2), TextAnchor.End),
                        Direction.Up => (root + new Point(0, 0.7), TextAnchor.Middle),
                        _ => (root + new Point(0, -0.25), TextAnchor.Middle),
                    };
                    return new SymbolGraphic[] { new SymbolLine(pin.End, root), new SymbolText(position, nameOfPin(pin.Number), anchor) };
                }),
            ],
            // Above the box, or past its corner when a pin comes out at the top.
            new(pins.Any(pin => pin.Outward == Direction.Up) ? box.Right + 0.3 : box.X, box.Y - 1.25));
    }

    private static SymbolLine Line(params (double X, double Y)[] points) =>
        new([.. points.Select(point => new Point(point.X, point.Y))]);

    private static SymbolRect Bar(double x, double y, double width, double height, Fill fill) =>
        new(new(x, y, width, height), fill);

    private static SymbolPolygon ArrowHead(Point tip, Point direction)
    {
        const double length = 0.4, halfWidth = 0.16;
        var scale = 1 / direction.DistanceTo(default);
        var (x, y) = (direction.X * scale, direction.Y * scale);
        var back = tip - new Point(x * length, y * length);
        var side = new Point(-y * halfWidth, x * halfWidth);
        return new(Fill.Solid, tip, back + side, back - side);
    }
}
