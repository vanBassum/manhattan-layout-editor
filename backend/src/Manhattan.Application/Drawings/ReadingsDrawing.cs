using System.Globalization;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>
/// The schematic with what was measured in it: the voltage at every net, the current at every arrow on a wire, and the
/// current and power of what amplifies or conducts. What has no room at its full size gets a place where it fits smaller.
/// </summary>
internal static class ReadingsDrawing
{
    private const double TextSize = 0.62;

    /// <summary>The sizes to look for room at, the largest first.</summary>
    private static readonly double[] Sizes = [TextSize, 0.45, 0.3, 0.2];

    /// <param name="readings">Null when nothing was measured.</param>
    public static Drawing Of(Design design, OperatingPointReadings? readings, IReadOnlyList<WireTrace> traces)
    {
        if (readings is null)
        {
            return SchematicDrawing.Of(design);
        }

        var schematic = SchematicDrawing.Of(design, traces);

        var off = readings.Transistors.Where(transistor => transistor.State == TransistorState.Off)
            .Select(transistor => transistor.Reference).ToHashSet();
        var parts = PartReadings(readings, off).ToList();
        IEnumerable<Reading> AtParts(Ink ink, Layer layer, Func<PartReading, string> textOf) => parts.Select(part => new Reading(
            new(default, textOf(part), TextSize, ink) { Part = part.Part, Layer = layer },
            size => AtPart(design.Parts[part.Part], NamesOf(part.Part, schematic), size)));

        // What is placed first has the first choice. The powers are last: they are hidden until somebody asks for them.
        var places = new FreePlaces(schematic.Items);
        return Drawing.Of(
        [
            .. schematic.Items,
            .. schematic.Items.Where(item => item.Part is { } part && off.Contains(part)).Select(Faded).OfType<DrawingItem>()
                .On(Layer.Currents),
            .. places.PutAll(AtParts(Ink.Current, Layer.Currents, part => part.Current)),
            .. OnWires(design, readings, traces, places),
            .. places.PutAll(AtParts(Ink.Power, Layer.Powers, part => part.Power)),
        ]);
    }

    /// <summary>The lines of a symbol once more, in the colour of what does nothing.</summary>
    private static DrawingItem? Faded(DrawingItem item) => item switch
    {
        PathItem path => path with { Stroke = Fade(path.Stroke), Fill = Fade(path.Fill) },
        CircleItem circle => circle with { Stroke = Fade(circle.Stroke), Fill = Fade(circle.Fill) },
        _ => null,
    };

    private static Ink? Fade(Ink? ink) => ink == Ink.Symbol ? Ink.Unused : ink;

    private static IEnumerable<PartReading> PartReadings(OperatingPointReadings readings, HashSet<string> off) =>
    [
        .. readings.Transistors.Select(transistor => new PartReading(
            transistor.Reference,
            off.Contains(transistor.Reference) ? "off" : Measured.Text(Math.Abs(transistor.CollectorAmps), "A"),
            Measured.Text(transistor.Watts, "W"))),
        .. readings.Diodes.Select(diode => new PartReading(
            diode.Reference, Measured.Text(diode.Amps, "A"), Measured.Text(diode.Watts, "W"))),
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
    /// The arrows and currents on the wires, and the voltages. An arrow stands where there is room for its current too.
    /// What runs through a resistor is the same on both sides of it, so that is said once.
    /// </summary>
    private static List<DrawingItem> OnWires(
        Design design, OperatingPointReadings readings, IReadOnlyList<WireTrace> traces, FreePlaces places)
    {
        const double smallest = 1e-6;
        const double smallestPart = 1e-3;
        var connectivity = design.Connect();
        var partsAt = design.Parts.Values.Where(part => part.PinEnds.Count() == 2)
            .SelectMany(part => part.PinEnds.Select(pin => (pin.End, part.Reference))).ToLookup(pin => pin.End, pin => pin.Reference);
        var currents =
            (from entry in traces.Index()
             let trace = entry.Item
             let current = trace.Current
             where current is not null
             orderby current.Amps descending, Length(current) descending
             select (entry.Index, Current: current, Parts: trace.Pieces.SelectMany(piece => partsAt[piece.Start].Concat(partsAt[piece.End])).ToHashSet()))
            .ToList();
        var least = Math.Min(smallest, smallestPart * currents.Select(current => current.Current.Amps).FirstOrDefault());

        var drawn = new List<DrawingItem>();
        var withoutRoom = new List<Reading>();
        var saidOf = new HashSet<string>();
        foreach (var (index, current, parts) in currents.Where(current => current.Current.Amps > least))
        {
            var net = connectivity.NetAt(current.From);
            Reading ReadingAt(double part) => new(
                new(default, Measured.Text(current.Amps, "A", digits: 3), TextSize, Ink.Current) { Net = net, Trace = index, Layer = Layer.Currents },
                size => AtArrow(current, part, size));
            var place = new[] { 0.5, 0.35, 0.65, 0.2, 0.8 }.MinBy(part =>
                (2 * places.CostOf(Arrow(current, part))) + (places.RoomFor(ReadingAt(part), TextSize) is null ? 1 : 0));

            var arrow = Arrow(current, place) with { Net = net, Trace = index, Layer = Layer.Currents };
            places.Take(arrow);
            drawn.Add(arrow);
            if (saidOf.Overlaps(parts))
            {
                continue;
            }

            saidOf.UnionWith(parts);
            if (places.RoomFor(ReadingAt(place), TextSize) is { } text)
            {
                places.TakeReading(text);
                drawn.Add(text);
            }
            else
            {
                withoutRoom.Add(ReadingAt(place));
            }
        }

        return [.. drawn, .. places.PutAll([.. AtNets(design, readings), .. withoutRoom])];
    }

    private static PathItem Arrow(WireCurrent current, double part)
    {
        const double length = 0.55;
        const double halfWidth = 0.22;
        var (middle, ahead) = OnWire(current, part);
        var aside = new Point(-ahead.Y, ahead.X) * halfWidth;
        var tail = middle + (ahead * (-length / 2));
        return new([[tail + aside, tail + (ahead * length), tail + (aside * -1)]], Closed: true) { Fill = Ink.Current };
    }

    private static IEnumerable<Spot> AtArrow(WireCurrent current, double part, double size)
    {
        const double gap = 0.35;
        var (middle, ahead) = OnWire(current, part);
        return ahead.X == 0 ? Beside(middle, gap, size) : AboveAndBelow(middle, gap, size);
    }

    /// <summary>A point of the wire, and one step in the direction of the current.</summary>
    private static (Point Middle, Point Ahead) OnWire(WireCurrent current, double part)
    {
        Point start = current.From;
        var way = (Point)current.To - start;
        return (start + (way * part), way * (1 / Math.Max(Math.Abs(way.X), Math.Abs(way.Y))));
    }

    private static IEnumerable<Reading> AtNets(Design design, OperatingPointReadings readings)
    {
        var connectivity = design.Connect();
        var wires = design.Wiring.Wires.ToLookup(wire => connectivity.NetOf(wire));
        var labels = design.Wiring.Labels.ToLookup(label => connectivity.NetAt(label.Position));
        return
        [
            .. from reading in readings.Nets
               where wires.Contains(reading.Net) || labels.Contains(reading.Net)
               select new Reading(
                   new(default, Measured.Text(reading.Volts, "V"), TextSize, Ink.Voltage) { Net = reading.Net, Layer = Layer.Voltages },
                   size =>
                   [
                       .. wires[reading.Net].OrderByDescending(Length).SelectMany(wire => Along(wire, size)),
                       .. labels[reading.Net].SelectMany(label => Around(label.Position, size)),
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

    private sealed record PartReading(string Part, string Current, string Power);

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
        [(1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"), (1e-6, "µ"), (1e-9, "n"), (1e-12, "p")];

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
