using System.Globalization;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>
/// The schematic with what was measured in it: on the wires an arrow with its current, and at one arrow of every net its
/// voltage. Beside a part is only what no wire can tell. What has no room at its full size gets a place where it fits smaller.
/// </summary>
internal static class ReadingsDrawing
{
    private const double TextSize = 0.62;
    private const double WarningMargin = 0.35;

    /// <summary>The sizes to look for room at, the largest first.</summary>
    private static readonly double[] Sizes = [TextSize, 0.52, 0.44, 0.37, 0.31, 0.26, 0.2];

    /// <param name="readings">Null when nothing was measured.</param>
    /// <param name="exceeded">The parts that get more than they can take.</param>
    public static Drawing Of(
        Design design, OperatingPointReadings? readings, IReadOnlyList<WireStretch> stretches, IReadOnlySet<string> exceeded)
    {
        if (readings is null)
        {
            return SchematicDrawing.Of(design);
        }

        var schematic = SchematicDrawing.Of(design, stretches);

        var off = readings.Transistors.Where(transistor => transistor.State == TransistorState.Off)
            .Select(transistor => transistor.Reference).ToHashSet();
        IEnumerable<Reading> AtParts(Ink ink, Layer layer, IEnumerable<(string Part, string Text)> texts) => texts.Select(text => new Reading(
            new(default, text.Text, TextSize, ink) { Part = text.Part, Layer = layer },
            size => AtPart(design.Parts[text.Part], NamesOf(text.Part, schematic), size)));

        // What is placed first has the first choice. The powers are last: they are hidden until somebody asks for them.
        var signs = exceeded.SelectMany(part => WarningSign(design.Parts[part])).ToList();
        var places = new FreePlaces([.. schematic.Items, .. signs]);
        return Drawing.Of(
        [
            .. exceeded.Select(part => WarningArea(design.Parts[part])),
            .. schematic.Items,
            .. signs,
            .. schematic.Items.Where(item => item.Part is { } part && off.Contains(part)).Select(Faded).OfType<DrawingItem>()
                .On(Layer.Currents),
            .. places.PutAll(AtParts(Ink.Current, Layer.Currents, off.Select(part => (part, "off")))),
            .. OnWires(design, readings, stretches, places),
            .. places.PutAll(AtParts(Ink.Power, Layer.Powers, Powers(readings))),
        ]);
    }

    /// <summary>Behind the symbol, so that nothing of that gets another colour.</summary>
    private static PathItem WarningArea(Part part) => new([[.. part.SymbolArea.Inflate(WarningMargin).Corners]], Closed: true)
    {
        Fill = Ink.WarningArea,
        Part = part.Reference,
        Layer = Layer.Limits,
    };

    /// <summary>At the corner of the area, also for who does not see all colours.</summary>
    private static DrawingItem[] WarningSign(Part part)
    {
        const double height = 0.8;
        var area = part.SymbolArea.Inflate(WarningMargin);
        var top = new Point(area.X + area.Width, area.Y - (height / 2));
        return
        [
            new PathItem([[top, top + new Point(height * 0.6, height), top + new Point(height * -0.6, height)]], Closed: true)
            {
                Fill = Ink.Warning,
                Part = part.Reference,
                Layer = Layer.Limits,
            },
            new TextItem(top + new Point(0, height * 0.88), "!", height * 0.75, Ink.Background, TextAnchor.Middle)
            {
                Part = part.Reference,
                Layer = Layer.Limits,
            },
        ];
    }

    /// <summary>The lines of a symbol once more, in the colour of what does nothing.</summary>
    private static DrawingItem? Faded(DrawingItem item) => item switch
    {
        PathItem path => path with { Stroke = Fade(path.Stroke), Fill = Fade(path.Fill) },
        CircleItem circle => circle with { Stroke = Fade(circle.Stroke), Fill = Fade(circle.Fill) },
        _ => null,
    };

    private static Ink? Fade(Ink? ink) => ink == Ink.Symbol ? Ink.Unused : ink;

    private static IEnumerable<(string Part, string Text)> Powers(OperatingPointReadings readings) =>
    [
        .. readings.Transistors.Select(transistor => (transistor.Reference, Measured.Text(transistor.Watts, "W"))),
        .. readings.Diodes.Select(diode => (diode.Reference, Measured.Text(diode.Watts, "W"))),
    ];

    /// <summary>The texts that say which part it is, from top to bottom.</summary>
    private static List<TextItem> NamesOf(string part, Drawing schematic) =>
    [
        .. schematic.Items.OfType<TextItem>().Where(text => text.Part == part && text.Layer is (Layer.References or Layer.Values))
            .OrderBy(text => text.Position.Y),
    ];

    /// <summary>With the name of the part if there is room, as next to its symbol it can look like the reading of another one.</summary>
    private static IEnumerable<Spot> AtPart(Part part, List<TextItem> names, double size)
    {
        const double line = TextSize * 1.25;
        var area = part.SymbolArea;
        var middle = area.X + (area.Width / 2);
        double[] heights = [0.5, 0.3, 0.7, 0.1, 0.9];
        return
        [
            .. new[] { 0, 1 }.SelectMany(lines => names.Count == 0 ? [] : new Spot[]
            {
                new(names[^1].Position + new Point(0, (lines * line) + (line - TextSize) + size), names[^1].Anchor),
                new(names[0].Position + new Point(0, -(lines + 1) * line), names[0].Anchor),
            }),
            .. heights.SelectMany(height => Beside(new(middle, area.Y + (area.Height * height)), (area.Width / 2) + 0.3, size)),
            .. AboveAndBelow(new(middle, area.Y + (area.Height / 2)), (area.Height / 2) + 0.2, size),
        ];
    }

    /// <summary>
    /// The arrows on the wires with their currents, and the voltages. What runs through a resistor is the same on both
    /// sides of it, so when room is short the second of those is the first to wait.
    /// </summary>
    private static List<DrawingItem> OnWires(
        Design design, OperatingPointReadings readings, IReadOnlyList<WireStretch> stretches, FreePlaces places)
    {
        const double smallest = 1e-6;
        const double smallestPart = 1e-3;
        var connectivity = design.Connect();
        var partsAt = design.Parts.Values.Where(part => part.PinEnds.Count() == 2)
            .SelectMany(part => part.PinEnds.Select(pin => (pin.End, part.Reference))).ToLookup(pin => pin.End, pin => pin.Reference);
        var currents =
            (from entry in stretches.Index()
             let stretch = entry.Item
             let current = stretch.Current
             where current is not null
             orderby current.Amps descending, Length(current) descending
             select (entry.Index, Current: current, Parts: stretch.Pieces.SelectMany(piece => partsAt[piece.Start].Concat(partsAt[piece.End])).ToHashSet()))
            .ToList();
        var least = Math.Min(smallest, smallestPart * currents.Select(current => current.Current.Amps).FirstOrDefault());

        var drawn = new List<DrawingItem>();
        var arrows = new List<PlacedArrow>();
        var waiting = new List<Reading>();
        var repeated = new List<Reading>();
        var saidOf = new HashSet<string>();
        foreach (var (index, current, parts) in currents.Where(current => current.Current.Amps > least))
        {
            var net = connectivity.NetAt(current.From);
            Reading CurrentAt(PlacedArrow arrow) => new(
                new(default, Measured.Text(current.Amps, "A", digits: 3), TextSize, Ink.Current) { Net = net, Stretch = index, Layer = Layer.Currents },
                arrow.Sides);
            var arrow = new[] { 0.5, 0.35, 0.65, 0.2, 0.8 }.Select(part => new PlacedArrow(net, current, part)).MinBy(arrow =>
                (2 * places.CostOf(Arrow(arrow))) + (places.RoomFor(CurrentAt(arrow), TextSize) is null ? 1 : 0))!;

            var shape = Arrow(arrow) with { Net = net, Stretch = index, Layer = Layer.Currents };
            places.Take(shape);
            drawn.Add(shape);
            arrows.Add(arrow);
            if (saidOf.Overlaps(parts))
            {
                repeated.Add(CurrentAt(arrow));
                continue;
            }

            saidOf.UnionWith(parts);
            if (places.RoomFor(CurrentAt(arrow), TextSize) is { } text)
            {
                places.TakeReading(text);
                drawn.Add(text);
            }
            else
            {
                waiting.Add(CurrentAt(arrow));
            }
        }

        return [.. drawn, .. places.PutAll([.. AtNets(design, readings, arrows), .. waiting, .. repeated])];
    }

    private static PathItem Arrow(PlacedArrow arrow)
    {
        const double length = 0.55;
        const double halfWidth = 0.22;
        var (middle, ahead) = arrow.OnWire;
        var aside = new Point(-ahead.Y, ahead.X) * halfWidth;
        var tail = middle + (ahead * (-length / 2));
        return new([[tail + aside, tail + (ahead * length), tail + (aside * -1)]], Closed: true) { Fill = Ink.Current };
    }

    /// <summary>One voltage for every net: at an arrow, or else at another wire of it, as there is no arrow where no current runs.</summary>
    private static IEnumerable<Reading> AtNets(Design design, OperatingPointReadings readings, List<PlacedArrow> arrows)
    {
        var connectivity = design.Connect();
        var wires = design.Wiring.Wires.ToLookup(wire => connectivity.NetOf(wire));
        var labels = design.Wiring.Labels.ToLookup(label => connectivity.NetAt(label.Position));
        var arrowsOn = arrows.ToLookup(arrow => arrow.Net);
        return
        [
            .. from reading in readings.Nets
               where wires.Contains(reading.Net) || labels.Contains(reading.Net)
               select new Reading(
                   new(default, Measured.Text(reading.Volts, "V"), TextSize, Ink.Voltage) { Net = reading.Net, Layer = Layer.Voltages },
                   size =>
                   [
                       .. arrowsOn[reading.Net].SelectMany(arrow => arrow.Sides(size).Reverse()),
                       .. wires[reading.Net].OrderByDescending(Length).SelectMany(wire => Along(wire, size)),
                       .. labels[reading.Net].SelectMany(label => Around(label.Position, size)),
                       .. wires[reading.Net].SelectMany(wire => Around(wire.Start, size).Concat(Around(wire.End, size))),
                   ]),
        ];
    }

    private static int Length(Wire wire) => Math.Abs(wire.End.X - wire.Start.X) + Math.Abs(wire.End.Y - wire.Start.Y);

    private static int Length(WireCurrent current) =>
        Math.Abs(current.To.X - current.From.X) + Math.Abs(current.To.Y - current.From.Y);

    private static IEnumerable<Spot> Along(Wire wire, double size) => new[] { 0.5, 0.25, 0.75 }.SelectMany(part =>
    {
        var at = wire.Start + ((wire.End - (Point)wire.Start) * part);
        return wire.Start.Y == wire.End.Y ? AboveAndBelow(at, 0.2, size) : Beside(at, 0.3, size);
    });

    private static IEnumerable<Spot> Around(Point at, double size) =>
        new[] { -0.2, 0.1 + (0.9 * size) }.SelectMany(y => new Spot[]
        {
            new(at + new Point(0.3, y), TextAnchor.Start),
            new(at + new Point(-0.3, y), TextAnchor.End),
        });

    private static Spot[] Beside(Point at, double gap, double size)
    {
        // Half a capital down to the baseline, so that the text is level with the point.
        var baseline = 0.36 * size;
        return [new(at + new Point(gap, baseline), TextAnchor.Start), new(at + new Point(-gap, baseline), TextAnchor.End)];
    }

    private static Spot[] AboveAndBelow(Point at, double gap, double size) =>
        [new(at + new Point(0, -gap), TextAnchor.Middle), new(at + new Point(0, gap + (0.8 * size)), TextAnchor.Middle)];

    /// <param name="Part">How far along the wire it is, from 0 to 1.</param>
    private sealed record PlacedArrow(string? Net, WireCurrent Current, double Part)
    {
        /// <summary>Its middle, and one step in the direction of the current.</summary>
        public (Point Middle, Point Ahead) OnWire
        {
            get
            {
                Point start = Current.From;
                var way = (Point)Current.To - start;
                return (start + (way * Part), way * (1 / Math.Max(Math.Abs(way.X), Math.Abs(way.Y))));
            }
        }

        /// <summary>First the side for its current, then the one for the voltage.</summary>
        public IEnumerable<Spot> Sides(double size)
        {
            const double gap = 0.35;
            var (middle, ahead) = OnWire;
            return ahead.X == 0 ? Beside(middle, gap, size) : AboveAndBelow(middle, gap, size);
        }
    }

    /// <summary>Where a text can stand, on its baseline.</summary>
    private readonly record struct Spot(Point At, TextAnchor Anchor);

    /// <param name="Text">Without its place.</param>
    /// <param name="SpotsAt">Where it can stand when it has this size, the best first.</param>
    private sealed record Reading(TextItem Text, Func<double, IEnumerable<Spot>> SpotsAt)
    {
        public IEnumerable<TextItem> At(double size) =>
            SpotsAt(size).Select(spot => Text with { Position = spot.At, Anchor = spot.Anchor, FitsUpTo = size });
    }

    /// <summary>Where nothing is drawn yet.</summary>
    private sealed class FreePlaces(IEnumerable<DrawingItem> drawn)
    {
        /// <summary>A text over another one cannot be read; a line through it is only less neat.</summary>
        private const int TextOverText = 10;

        /// <summary>What two texts beside each other need between them to be read as two.</summary>
        private const double Between = 0.1;

        private readonly List<(Rect Space, int Cost)> _taken = [.. drawn.SelectMany(SpaceOf)];
        private readonly List<TextItem> _readings = [];

        public void Take(DrawingItem item) => _taken.AddRange(SpaceOf(item));

        public void TakeReading(TextItem reading) => _readings.Add(reading);

        public int CostOf(DrawingItem item) => CostOf(SpaceOf(item).Single().Space, TextSize);

        /// <summary>The first place where it covers nothing at this size, or null.</summary>
        public TextItem? RoomFor(Reading reading, double size) => reading.At(size).FirstOrDefault(text => CostOf(text, size) == 0);

        /// <summary>Every reading at the largest size that has room. What never has, stands where it is the least in the way.</summary>
        public List<TextItem> PutAll(IEnumerable<Reading> readings)
        {
            var placed = new List<TextItem>();
            void Put(TextItem text)
            {
                TakeReading(text);
                placed.Add(text);
            }

            var waiting = readings.ToList();
            foreach (var size in Sizes)
            {
                waiting.RemoveAll(reading =>
                {
                    var text = RoomFor(reading, size);
                    if (text is not null)
                    {
                        Put(text);
                    }

                    return text is not null;
                });
            }

            foreach (var reading in waiting)
            {
                Put(reading.At(Sizes[^1]).MinBy(text => CostOf(text, Sizes[^1]))!);
            }

            return placed;
        }

        private int CostOf(TextItem text, double size)
        {
            var space = SpaceOf(text with { Size = size }).Single().Space;
            return CostOf(space with { X = space.X - Between, Width = space.Width + (2 * Between) }, size);
        }

        /// <param name="size">Of all readings: where this one is drawn smaller, the others are too.</param>
        private int CostOf(Rect space, double size) =>
            _taken.Concat(_readings.SelectMany(reading => SpaceOf(reading with { Size = size })))
                .Where(taken => taken.Space.Overlaps(space)).Sum(taken => taken.Cost);

        /// <summary>Lines one by one, as a wire around a corner leaves room inside.</summary>
        private static IEnumerable<(Rect Space, int Cost)> SpaceOf(DrawingItem item) => item is PathItem { Closed: false } path
            ? path.Lines.SelectMany(line => line.Zip(line.Skip(1), (start, end) => (Rect.Around([start, end])!.Value.Inflate(0.05), 1)))
            : [(Rect.Around([.. item.Extent])!.Value, item is TextItem ? TextOverText : 1)];
    }
}

/// <summary>Measured values as people read them.</summary>
internal static class Measured
{
    private static readonly (double Scale, string Prefix)[] Prefixes =
        [(1e9, "G"), (1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"), (1e-6, "µ"), (1e-9, "n"), (1e-12, "p")];

    /// <summary>With the prefix that fits, such as "438.3 µA".</summary>
    public static string Text(double value, string unit, int digits = 4)
    {
        var rounded = double.Parse(value.ToString($"E{digits - 1}", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);
        var (scale, prefix) = Prefixes.FirstOrDefault(prefix => Math.Abs(rounded) >= prefix.Scale);
        return prefix is null
            ? $"0 {unit}"
            : $"{(rounded / scale).ToString($"G{digits}", CultureInfo.InvariantCulture)} {prefix}{unit}";
    }
}
