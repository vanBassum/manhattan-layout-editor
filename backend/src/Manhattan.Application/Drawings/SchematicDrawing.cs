using System.Collections.Immutable;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>Draws a schematic, in grid steps.</summary>
internal static class SchematicDrawing
{
    private const double LineWidth = 0.1;
    private const double TextSize = 0.62;
    private const double LineHeight = 0.7;

    /// <summary>From the middle of a capital to its baseline.</summary>
    private const double HalfCapital = 0.22;

    public static Drawing Of(Design design)
    {
        var connectivity = design.Connect();
        return Of(design, connectivity, design.Wiring.Wires.Select(wire => Line(Ink.Wire, wire.Start, wire.End) with { Net = connectivity.NetOf(wire) }));
    }

    /// <summary>With each stretch of wire as one item, to find it by.</summary>
    public static Drawing Of(Design design, IReadOnlyList<WireStretch> stretches)
    {
        var connectivity = design.Connect();
        return Of(design, connectivity, stretches.Select((stretch, index) => new PathItem([.. stretch.Pieces.Select(piece => ImmutableArray.Create<Point>(piece.Start, piece.End))])
        {
            Stroke = Ink.Wire,
            StrokeWidth = LineWidth,
            Net = connectivity.NetOf(stretch.Pieces[0]),
            Stretch = index,
        }));
    }

    private static Drawing Of(Design design, Connectivity connectivity, IEnumerable<PathItem> wires)
    {
        var parts = design.Parts.Values.ToList();
        return Drawing.Of(
        [
            .. wires,
            .. parts.SelectMany(part => Symbol(part).Showing(part.Reference)),
            .. connectivity.Junctions.Select(point => new CircleItem(point, 0.17) { Fill = Ink.Wire, Net = connectivity.NetAt(point) }),
            .. design.Wiring.Labels.SelectMany(label => Label(label, AwayFrom(label.Position, design))
                .Showing(net: connectivity.NetAt(label.Position))),
            .. parts.SelectMany(part => PartText(part).Showing(part.Reference)),
            .. parts.SelectMany(part => PinMarks(part, connectivity.Netlist).Showing(part.Reference)),
            .. connectivity.LooseEnds.Concat(connectivity.LooseLabels.Select(label => label.Position))
                .Select(point => Mark(point) with { Net = connectivity.NetAt(point) }),
        ]);
    }

    private static IEnumerable<DrawingItem> Symbol(Part part)
    {
        var placement = part.SymbolPlacement;
        Point Place(Point point) => placement.Position + placement.Orientation.Apply(point);

        return part.Definition.Symbol.Graphics.Select(DrawingItem (graphic) => graphic switch
        {
            SymbolLine line => Line(Ink.Symbol, [.. line.Points.Select(Place)]),
            SymbolPolygon polygon => Shape(polygon.Points.Select(Place), polygon.Fill),
            SymbolRect rect => Shape(rect.Area.Corners.Select(Place), rect.Fill),
            SymbolCircle circle => new CircleItem(Place(circle.Center), circle.Radius)
            {
                Fill = InkFor(circle.Fill),
                Stroke = Ink.Symbol,
                StrokeWidth = LineWidth,
            },
            SymbolText text => TextInSymbol(text, placement),
            _ => throw new ArgumentOutOfRangeException(nameof(part)),
        });
    }

    /// <summary>
    /// The symbol again, to lay over itself with its lines in another colour. The lines to its pins stay as they are, and so
    /// does what is filled.
    /// </summary>
    public static IEnumerable<DrawingItem> Outline(Part part, Ink ink)
    {
        var pins = part.PinEnds.Select(pin => (Point)pin.End).ToHashSet();
        return Symbol(part).Where(item => item is not TextItem).Select(item => item switch
        {
            PathItem { Fill: not Ink.Symbol } path when !path.Extent.Any(pins.Contains) => path with { Stroke = ink },
            CircleItem { Fill: not Ink.Symbol } circle => circle with { Stroke = ink },
            _ => item,
        });
    }

    /// <summary>The text turns with the symbol but stays upright, so it can come to grow the other way.</summary>
    private static TextItem TextInSymbol(SymbolText text, SymbolPlacement placement)
    {
        var grows = placement.Orientation.Apply(
            new Point(text.Anchor switch { TextAnchor.Start => 1, TextAnchor.Middle => 0, _ => -1 }, 0));
        var middle = placement.Position + placement.Orientation.Apply(text.Position - new Point(0, HalfCapital));
        var anchor = grows.X switch { > 0 => TextAnchor.Start, < 0 => TextAnchor.End, _ => TextAnchor.Middle };
        return new(middle + new Point(0, HalfCapital + (grows.Y * HalfCapital)), text.Text, TextSize, Ink.Text, anchor)
        {
            Layer = Layer.PinNames,
        };
    }

    private static IEnumerable<DrawingItem> PartText(Part part)
    {
        var start = TextStart(part);
        yield return new TextItem(start + new Point(0, 0.46), part.Reference, TextSize, Ink.Text) { Layer = Layer.References };
        if (part.Value.Length > 0)
        {
            yield return new TextItem(start + new Point(0, 0.46 + LineHeight), part.Value, TextSize, Ink.MutedText) { Layer = Layer.Values };
        }
    }

    /// <summary>Where the symbol has its text. Beside or above it when it is turned, as that place turns into its lines.</summary>
    private static Point TextStart(Part part)
    {
        var (placement, area) = (part.SymbolPlacement, part.SymbolArea);
        return placement switch
        {
            { TextOffset: { } offset } => placement.Position + offset,
            { Orientation: { Rotation: Turn.None, Mirrored: false } } =>
                placement.Position + part.Definition.Symbol.TextPosition,
            _ when area.Width >= area.Height => new(area.X, area.Y - (2 * LineHeight)),
            _ => new(area.Right + 0.3, area.Y + (area.Height / 2) - (2 * LineHeight)),
        };
    }

    private static IEnumerable<DrawingItem> PinMarks(Part part, Netlist netlist)
    {
        foreach (var (pin, end) in part.PinEnds)
        {
            var connected = netlist.NetOf(pin) is not null;
            if (part.NoConnects.Contains(pin.Number))
            {
                const double size = 0.25;
                var ink = connected ? Ink.Problem : Ink.Symbol;
                yield return Line(ink, end + new Point(-size, -size), end + new Point(size, size));
                yield return Line(ink, end + new Point(-size, size), end + new Point(size, -size));
            }
            else if (!connected)
            {
                yield return Mark(end);
            }
        }
    }

    /// <summary>A circle around something that connects to nothing.</summary>
    private static CircleItem Mark(GridPoint point) =>
        new(point, 0.25) { Stroke = Ink.Problem, StrokeWidth = LineWidth };

    private static IEnumerable<DrawingItem> Label(NetLabel label, Direction away)
    {
        Point at = label.Position;
        Point Turned(double x, double y) => at + new Point(x, y).Rotate((int)label.Rotation);

        switch (label.Style)
        {
            case LabelStyle.Ground:
                return
                [
                    Line(Ink.Symbol, at, Turned(0, 1)),
                    Line(Ink.Symbol, Turned(-0.6, 1), Turned(0.6, 1)),
                    Line(Ink.Symbol, Turned(-0.38, 1.25), Turned(0.38, 1.25)),
                    Line(Ink.Symbol, Turned(-0.16, 1.5), Turned(0.16, 1.5)),
                    Name(label.Name, Turned(0, 1.5), Direction.Down.Turned(label.Rotation)),
                ];
            case LabelStyle.Power:
                return
                [
                    Line(Ink.Symbol, at, Turned(0, -1)),
                    Line(Ink.Symbol, Turned(-0.6, -1), Turned(0.6, -1)),
                    Name(label.Name, Turned(0, -1), Direction.Up.Turned(label.Rotation)),
                ];
            case LabelStyle.Terminal:
                const double radius = 0.35;
                return
                [
                    new CircleItem(at, radius) { Fill = Ink.Background, Stroke = Ink.Symbol, StrokeWidth = LineWidth },
                    Line(Ink.Symbol, at + (new Point(-radius, radius) * 0.7), at + (new Point(radius, -radius) * 0.7)),
                    Name(label.Name, at + ((Point)away.Step() * radius), away),
                ];
            case LabelStyle.Flag:
                return Flag(label.Name, at, away);
            default:
                // A ground, supply, terminal or flag is a symbol of its own; a name alone only explains the wire.
                return [Name(label.Name, at, away) with { Layer = Layer.NetNames }];
        }
    }

    private static TextItem Name(string name, Point from, Direction direction) => direction switch
    {
        Direction.Right => new(from + new Point(0.25, HalfCapital), name, TextSize, Ink.NetName),
        Direction.Left => new(from + new Point(-0.25, HalfCapital), name, TextSize, Ink.NetName, TextAnchor.End),
        Direction.Up => new(from + new Point(0, -0.25), name, TextSize, Ink.NetName, TextAnchor.Middle),
        _ => new(from + new Point(0, 0.25 + (2 * HalfCapital)), name, TextSize, Ink.NetName, TextAnchor.Middle),
    };

    /// <summary>The name in a flag with its tip at the point. Above or below the point the name stays level.</summary>
    private static IEnumerable<DrawingItem> Flag(string name, Point at, Direction away)
    {
        const double half = 0.45;
        var length = TextItem.WidthOf(name, TextSize) + 0.4;
        Point step = away.Step();
        Point[] corners = step.X != 0
            ?
            [
                new(0, 0), new(step.X * half, -half), new(step.X * (half + length), -half),
                new(step.X * (half + length), half), new(step.X * half, half),
            ]
            :
            [
                new(0, 0), new(length / 2, step.Y * half), new(length / 2, step.Y * 3 * half),
                new(-length / 2, step.Y * 3 * half), new(-length / 2, step.Y * half),
            ];
        var middle = step.X != 0 ? new Point(step.X * (half + (length / 2)), 0) : new Point(0, step.Y * 2 * half);
        return
        [
            new PathItem([[.. corners.Select(corner => at + corner)]], Closed: true)
            {
                Fill = Ink.Background,
                Stroke = Ink.Symbol,
                StrokeWidth = LineWidth,
            },
            new TextItem(at + middle + new Point(0, HalfCapital), name, TextSize, Ink.NetName, TextAnchor.Middle),
        ];
    }

    /// <summary>The side of a point where there is room for the name of a label: no wire and no symbol.</summary>
    private static Direction AwayFrom(GridPoint point, Design design)
    {
        var pins = design.Parts.Values
            .SelectMany(part => part.Definition.Symbol.Pins.Select(pin => (
                End: part.SymbolPlacement.ToSchematic(pin.End),
                Outward: part.SymbolPlacement.Orientation.Apply(pin.Outward))))
            .Where(pin => pin.End == point)
            .Select(pin => pin.Outward)
            .ToList();
        bool IsFree(Direction direction)
        {
            var next = point + direction.Step();
            return !pins.Exists(outward => next == point - outward.Step())
                && !design.Wiring.Wires.Any(wire => wire.Touches(point) && wire.Touches(next));
        }

        // Straight on from the wire or pin reads best, then above it.
        Direction[] sides = [Direction.Up, Direction.Right, Direction.Down, Direction.Left];
        var straightOn = sides.Where(side => !IsFree(side)).Select(side => side.Turned(Turn.Half));
        return straightOn.Concat(sides).Where(IsFree).Append(Direction.Up).First();
    }

    private static PathItem Line(Ink ink, params ImmutableArray<Point> points) =>
        new([points]) { Stroke = ink, StrokeWidth = LineWidth };

    private static PathItem Shape(IEnumerable<Point> corners, Fill fill) =>
        new([[.. corners]], Closed: true) { Fill = InkFor(fill), Stroke = Ink.Symbol, StrokeWidth = LineWidth };

    private static Ink? InkFor(Fill fill) => fill switch
    {
        Fill.Solid => Ink.Symbol,
        Fill.Open => Ink.Background,
        Fill.Body => Ink.SymbolBody,
        _ => null,
    };
}
