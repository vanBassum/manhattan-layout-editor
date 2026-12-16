using System.Globalization;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>The schematic with what was measured in it: the voltage at every net, and the current and power of what amplifies or conducts.</summary>
internal static class ReadingsDrawing
{
    private const double TextSize = 0.62;

    /// <param name="readings">Null when nothing was measured.</param>
    public static Drawing Of(Design design, OperatingPointReadings? readings, IReadOnlyList<WireCurrent> wires)
    {
        var schematic = SchematicDrawing.Of(design);
        if (readings is null)
        {
            return schematic;
        }

        var places = new FreePlaces(schematic.Items);
        var off = readings.Transistors.Where(transistor => transistor.State == TransistorState.Off)
            .Select(transistor => transistor.Reference).ToHashSet();
        return Drawing.Of(
        [
            .. schematic.Items,
            .. schematic.Items.Where(item => item.Part is { } part && off.Contains(part)).Select(Faded).OfType<DrawingItem>()
                .On(Layer.Currents),
            .. PartReadings(readings, off).SelectMany(reading => AtPart(design.Parts[reading.Part], NamesOf(reading.Part, schematic), reading, places)),
            .. AtNets(design, readings, places),
            .. Arrows(design, wires, places),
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
            off.Contains(transistor.Reference) ? "off" : Measured.Text(transistor.CollectorAmps, "A"),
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
    private static IEnumerable<DrawingItem> AtPart(Part part, List<TextItem> names, PartReading reading, FreePlaces places)
    {
        const double line = TextSize * 1.25;
        var area = part.SymbolArea;
        var middle = area.X + (area.Width / 2);
        double[] heights = [0.5, 0.3, 0.7, 0.1, 0.9];
        TextItem Place(string text, Ink ink) => places.Take(
            [
                .. new[] { 1, 2 }.SelectMany(lines => names.Count == 0 ? [] : new TextItem[]
                {
                    new(names[^1].Position + new Point(0, lines * line), text, TextSize, ink, names[^1].Anchor),
                    new(names[0].Position + new Point(0, -lines * line), text, TextSize, ink, names[0].Anchor),
                }),
                .. heights.SelectMany(height => new TextItem[]
                {
                    new(new(area.Right + 0.3, area.Y + (area.Height * height) + 0.22), text, TextSize, ink),
                    new(new(area.X - 0.3, area.Y + (area.Height * height) + 0.22), text, TextSize, ink, TextAnchor.End),
                }),
                new(new(middle, area.Y - 0.3), text, TextSize, ink, TextAnchor.Middle),
                new(new(middle, area.Bottom + 0.75), text, TextSize, ink, TextAnchor.Middle),
            ]);
        yield return Place(reading.Current, Ink.Current) with { Part = part.Reference, Layer = Layer.Currents };
        yield return Place(reading.Power, Ink.Power) with { Part = part.Reference, Layer = Layer.Powers };
    }

    private static IEnumerable<DrawingItem> AtNets(Design design, OperatingPointReadings readings, FreePlaces places)
    {
        var connectivity = design.Connect();
        var wires = design.Wiring.Wires.ToLookup(wire => connectivity.NetOf(wire));
        var labels = design.Wiring.Labels.ToLookup(label => connectivity.NetAt(label.Position));
        foreach (var (net, volts) in readings.Nets)
        {
            TextItem[] candidates =
            [
                .. wires[net].OrderByDescending(Length).SelectMany(wire => Along(wire, Measured.Text(volts, "V"))),
                .. labels[net].SelectMany(label => Around(label.Position, Measured.Text(volts, "V"))),
            ];
            if (candidates.Length > 0)
            {
                yield return places.Take(candidates) with { Net = net, Layer = Layer.Voltages };
            }
        }
    }

    /// <summary>Which way the current goes, on every stretch of wire where there is one worth to mention.</summary>
    private static IEnumerable<DrawingItem> Arrows(Design design, IReadOnlyList<WireCurrent> wires, FreePlaces places)
    {
        const double smallest = 1e-6;
        const double smallestPart = 1e-3;
        var connectivity = design.Connect();
        var least = Math.Min(smallest, smallestPart * wires.Select(wire => wire.Amps).DefaultIfEmpty().Max());
        return
        [
            .. from wire in wires
               where wire.Amps > least
               select places.Take([.. new[] { 0.5, 0.35, 0.65, 0.2, 0.8 }.Select(part => Arrow(wire, part))]) with
               {
                   Net = connectivity.NetAt(wire.From),
                   Layer = Layer.Currents,
               },
        ];
    }

    private static PathItem Arrow(WireCurrent wire, double part)
    {
        const double length = 0.55;
        const double halfWidth = 0.22;
        Point start = wire.From;
        var way = (Point)wire.To - start;
        var ahead = way * (1 / Math.Max(Math.Abs(way.X), Math.Abs(way.Y)));
        var aside = new Point(-ahead.Y, ahead.X) * halfWidth;
        var tail = start + (way * part) + (ahead * (-length / 2));
        return new([[tail + aside, tail + (ahead * length), tail + (aside * -1)]], Closed: true) { Fill = Ink.Unused };
    }

    private static int Length(Wire wire) => Math.Abs(wire.End.X - wire.Start.X) + Math.Abs(wire.End.Y - wire.Start.Y);

    private static IEnumerable<TextItem> Along(Wire wire, string text)
    {
        foreach (var part in new[] { 0.5, 0.25, 0.75 })
        {
            var at = wire.Start + ((wire.End - (Point)wire.Start) * part);
            if (wire.Start.Y == wire.End.Y)
            {
                yield return new(at + new Point(0, -0.2), text, TextSize, Ink.Voltage, TextAnchor.Middle);
                yield return new(at + new Point(0, 0.65), text, TextSize, Ink.Voltage, TextAnchor.Middle);
            }
            else
            {
                yield return new(at + new Point(0.3, 0.22), text, TextSize, Ink.Voltage);
                yield return new(at + new Point(-0.3, 0.22), text, TextSize, Ink.Voltage, TextAnchor.End);
            }
        }
    }

    private static IEnumerable<TextItem> Around(Point at, string text) =>
    [
        new(at + new Point(0.3, -0.2), text, TextSize, Ink.Voltage),
        new(at + new Point(0.3, 0.65), text, TextSize, Ink.Voltage),
        new(at + new Point(-0.3, -0.2), text, TextSize, Ink.Voltage, TextAnchor.End),
        new(at + new Point(-0.3, 0.65), text, TextSize, Ink.Voltage, TextAnchor.End),
    ];

    private sealed record PartReading(string Part, string Current, string Power);

    /// <summary>Where nothing is drawn yet.</summary>
    private sealed class FreePlaces(IEnumerable<DrawingItem> drawn)
    {
        /// <summary>A text over another one cannot be read; a line through it is only less neat.</summary>
        private const int TextOverText = 10;

        /// <summary>What two texts beside each other need between them to be read as two.</summary>
        private const double Between = 0.1;

        private readonly List<(Rect Space, int Cost)> _taken = [.. drawn.SelectMany(SpaceOf)];

        /// <summary>The first of the candidates that is in nobody's way, or the one that is the least.</summary>
        public T Take<T>(IReadOnlyList<T> candidates)
            where T : DrawingItem
        {
            var best = candidates.MinBy(candidate =>
            {
                var space = SpaceOf(candidate).Single().Space;
                space = space with { X = space.X - Between, Width = space.Width + (2 * Between) };
                return _taken.Where(taken => taken.Space.Overlaps(space)).Sum(taken => taken.Cost);
            })!;
            _taken.AddRange(SpaceOf(best));
            return best;
        }

        /// <summary>Lines one by one, as a wire around a corner leaves room inside.</summary>
        private static IEnumerable<(Rect Space, int Cost)> SpaceOf(DrawingItem item) => item is PathItem { Closed: false } path
            ? path.Lines.SelectMany(line => line.Zip(line.Skip(1), (start, end) => (Rect.Around([start, end])!.Value.Inflate(0.05), 1)))
            : [(Rect.Around([.. item.Extent])!.Value, item is TextItem ? TextOverText : 1)];
    }
}

/// <summary>Measured values as people read them.</summary>
internal static class Measured
{
    private const int Digits = 4;

    private static readonly (double Scale, string Prefix)[] Prefixes =
        [(1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"), (1e-6, "µ"), (1e-9, "n"), (1e-12, "p")];

    /// <summary>Four digits with the prefix that fits, such as "438.3 µA".</summary>
    public static string Text(double value, string unit)
    {
        var rounded = double.Parse(value.ToString($"E{Digits - 1}", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);
        var (scale, prefix) = Prefixes.FirstOrDefault(prefix => Math.Abs(rounded) >= prefix.Scale);
        return prefix is null
            ? $"0 {unit}"
            : $"{(rounded / scale).ToString($"G{Digits}", CultureInfo.InvariantCulture)} {prefix}{unit}";
    }
}
