using System.Collections.Immutable;
using System.Globalization;
using Manhattan.Domain;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Drawings;

/// <summary>A graph of a measurement: curves along one horizontal axis and one or two vertical ones.</summary>
/// <param name="Y">The left one, and the right one when there are two.</param>
internal sealed record Chart(string Title, ChartAxis X, IReadOnlyList<ChartAxis> Y, IReadOnlyList<ChartCurve> Curves)
{
    /// <summary>Points with a name, such as the harmonics of a spectrum.</summary>
    public IReadOnlyList<ChartMark> Marks { get; init; } = [];

    /// <summary>On the left axis: what is below it cannot be told from an error in the calculation.</summary>
    public double? Floor { get; init; }

    /// <summary>What to look out for, said beside the picture.</summary>
    public IReadOnlyList<string> Notes { get; init; } = [];
}

/// <param name="Unit">Written with a prefix along the axis when it is one of the units that has them, such as "V".</param>
/// <param name="From">Left out: as far as the curves go.</param>
internal sealed record ChartAxis(string Label, string Unit, bool IsLog = false, double? From = null, double? To = null);

/// <param name="X">For every value.</param>
/// <param name="Y">Null where there is none: the line has a gap there.</param>
/// <param name="Axis">0 for the left one, 1 for the right one.</param>
/// <param name="Color">Its place in the order of the colours.</param>
internal sealed record ChartCurve(string Name, IReadOnlyList<double> X, IReadOnlyList<double?> Y, int Axis, int Color);

internal sealed record ChartMark(double X, double Y, string Text, int Color);

/// <summary>
/// Turns a graph into a drawing in pixels, so that the screenshot renderer draws it as it draws the schematic. How it is laid
/// out follows the picture that the viewer saves (export.ts): the same colours, the same steps along the axes.
/// </summary>
internal static class ChartDrawing
{
    private const double Left = 76;
    private const double Bottom = 54;
    private const double TickText = 12;
    private const double LineWidth = 1.75;

    /// <summary>Units that are written with a prefix, such as "2.5 mV". Others get their unit in the title of the axis.</summary>
    private static readonly HashSet<string> WithPrefix = ["V", "A", "W", "Ω", "F", "H", "Hz", "s", "V/A", "A/V"];

    private static readonly Ink[] Series = [Ink.Series1, Ink.Series2, Ink.Series3, Ink.Series4, Ink.Series5, Ink.Series6, Ink.Series7, Ink.Series8];

    public static Drawing Of(Chart chart, int width, int height)
    {
        if (chart.Y.Count is < 1 or > 2)
        {
            throw new ArgumentException("A graph has one or two vertical axes.", nameof(chart));
        }

        var items = new List<DrawingItem>();
        var legend = Legend(chart.Curves, Left, width - 24, 46).ToList();
        var top = (legend.Count == 0 ? 46 : legend.Max(item => item.Extent.Max(point => point.Y))) + 30;
        var right = width - (chart.Y.Count > 1 ? 76 : 24);
        var bottom = height - Bottom;
        if (right - Left < 100 || bottom - top < 60)
        {
            throw new DomainException("The picture is too small for this graph: make it wider or higher, or show fewer channels.");
        }

        var x = Scale.Of(chart.X, chart.Curves.SelectMany(curve => curve.X.Select(value => (double?)value)), Left, right, isAcross: true);
        var y = chart.Y.Select((axis, k) => Scale.Of(
            axis,
            chart.Curves.Where(curve => curve.Axis == k).SelectMany(curve => Inside(curve, x)),
            bottom,
            top,
            isAcross: false)).ToList();

        items.Add(new TextItem(new(Left, 26), chart.Title, 15, Ink.Text));
        items.AddRange(legend);
        if (chart.Floor is { } floor && y[0].PlaceOf(floor) is { } floorAt && floorAt > top)
        {
            var edge = Math.Min(floorAt, bottom);
            items.Add(new PathItem([[new(Left, edge), new(right, edge), new(right, bottom), new(Left, bottom)]], Closed: true) { Fill = Ink.Ruler });
            items.Add(new TextItem(new(Left + 8, bottom - 6), "Below: as large as the error of the calculation", 11, Ink.MutedText));
        }

        foreach (var tick in x.Minor)
        {
            items.Add(Line(new(x.At(tick), top), new(x.At(tick), bottom), Ink.Ruler, 1));
        }

        var said = double.NegativeInfinity;
        foreach (var tick in x.Ticks)
        {
            var at = x.At(tick);
            items.Add(Line(new(at, top), new(at, bottom), Ink.Grid, 1));
            var text = x.Text(tick);
            var half = TextItem.WidthOf(text, TickText) / 2;
            if (at - half > said + 6)
            {
                items.Add(new TextItem(new(at, bottom + 18), text, TickText, Ink.MutedText, TextAnchor.Middle));
                said = at + half;
            }
        }

        for (var k = 0; k < y.Count; k++)
        {
            var isLeft = k == 0;
            foreach (var tick in y[k].Ticks)
            {
                var at = y[k].At(tick);
                if (isLeft)
                {
                    items.Add(Line(new(Left, at), new(right, at), Ink.Grid, 1));
                }

                items.Add(new TextItem(
                    new(isLeft ? Left - 8 : right + 8, at + 4), y[k].Text(tick), TickText, Ink.MutedText, isLeft ? TextAnchor.End : TextAnchor.Start));
            }

            var edge = isLeft ? Left : right;
            items.Add(Line(new(edge, top), new(edge, bottom), Ink.Text, 1));
            // Above the axis, from its edge inwards.
            items.Add(new TextItem(new(isLeft ? Left - 8 : right + 8, top - 12), TitleOf(chart.Y[k]), 12, Ink.Text, isLeft ? TextAnchor.Start : TextAnchor.End));
        }

        items.Add(Line(new(Left, bottom), new(right, bottom), Ink.Text, 1));
        items.Add(new TextItem(new((Left + right) / 2, height - 14), TitleOf(chart.X), 13, Ink.Text, TextAnchor.Middle));

        var box = new Rect(Left, top, right - Left, bottom - top);
        foreach (var curve in chart.Curves)
        {
            var ink = Series[curve.Color % Series.Length];
            var points = curve.X.Zip(curve.Y, (along, value) => value is { } up && x.PlaceOf(along) is { } left && y[curve.Axis].PlaceOf(up) is { } height
                ? new Point(left, height)
                : (Point?)null).ToList();
            var lines = Clip(points, box);
            if (lines.Count > 0)
            {
                items.Add(new PathItem([.. lines.Where(line => line.Length > 1).Select(line => line.ToImmutableArray())]) { Stroke = ink, StrokeWidth = LineWidth });
                items.AddRange(lines.Where(line => line.Length == 1).Select(dot => new CircleItem(dot[0], LineWidth) { Fill = ink }));
            }
        }

        foreach (var mark in chart.Marks)
        {
            if (x.PlaceOf(mark.X) is { } left && y[0].PlaceOf(mark.Y) is { } up && Holds(box, new(left, up)))
            {
                var ink = Series[mark.Color % Series.Length];
                items.Add(new CircleItem(new(left, up), 3.5) { Fill = ink });
                items.Add(new TextItem(new(left, up - 8), mark.Text, 11, Ink.Text, TextAnchor.Middle));
            }
        }

        return new(new Rect(0, 0, width, height), [.. items]);
    }

    private static bool Holds(Rect box, Point point) =>
        point.X >= box.X - 1e-9 && point.X <= box.Right + 1e-9 && point.Y >= box.Y - 1e-9 && point.Y <= box.Bottom + 1e-9;

    private static string TitleOf(ChartAxis axis) =>
        WithPrefix.Contains(axis.Unit) || axis.Unit.Length == 0 ? axis.Label : $"{axis.Label} ({axis.Unit})";

    private static PathItem Line(Point from, Point to, Ink ink, double width) => new([[from, to]]) { Stroke = ink, StrokeWidth = width };

    /// <summary>A line and the name of every curve, one after the other, on as many rows as they need.</summary>
    private static IEnumerable<DrawingItem> Legend(IReadOnlyList<ChartCurve> curves, double left, double right, double top)
    {

        var (at, row) = (left, top);
        foreach (var curve in curves)
        {
            var width = 26 + TextItem.WidthOf(curve.Name, 12) + 18;
            if (at + width > right && at > left)
            {
                (at, row) = (left, row + 18);
            }

            yield return Line(new(at, row - 4), new(at + 20, row - 4), Series[curve.Color % Series.Length], 2.5);
            yield return new TextItem(new(at + 26, row), curve.Name, 12, Ink.Text);
            at += width;
        }
    }

    /// <summary>The values of a curve within what is shown along x, for the range of its axis.</summary>
    private static IEnumerable<double?> Inside(ChartCurve curve, Scale x) =>
        curve.X.Zip(curve.Y, (along, value) => along >= x.From && along <= x.To ? value : null);

    /// <summary>The parts of a line that are in the box. A point without neighbours inside is a line of one point.</summary>
    internal static List<Point[]> Clip(IReadOnlyList<Point?> points, Rect box)
    {
        var (lines, line) = (new List<Point[]>(), new List<Point>());
        void End()
        {
            if (line.Count > 0)
            {
                lines.Add([.. line]);
                line.Clear();
            }
        }

        for (var k = 0; k < points.Count; k++)
        {
            if (points[k] is not { } point)
            {
                End();
                continue;
            }

            if (k == 0 || points[k - 1] is not { } before)
            {
                if (Holds(box, point))
                {
                    line.Add(point);
                }

                continue;
            }

            if (Segment(before, point, box) is not var (from, to))
            {
                End();
                continue;
            }

            if (line.Count == 0 || line[^1] != from)
            {
                End();
                line.Add(from);
            }

            line.Add(to);
            if (to != point)
            {
                End();
            }
        }

        End();
        return lines;
    }

    /// <summary>The part of a straight line that is in the box (Liang and Barsky). Null when none is.</summary>
    private static (Point From, Point To)? Segment(Point from, Point to, Rect box)
    {
        var (dx, dy) = (to.X - from.X, to.Y - from.Y);
        var (enter, leave) = (0.0, 1.0);
        foreach (var (p, q) in new[] { (-dx, from.X - box.X), (dx, box.Right - from.X), (-dy, from.Y - box.Y), (dy, box.Bottom - from.Y) })
        {
            if (p == 0)
            {
                if (q < 0)
                {
                    return null;
                }

                continue;
            }

            var r = q / p;
            if (p < 0)
            {
                enter = Math.Max(enter, r);
            }
            else
            {
                leave = Math.Min(leave, r);
            }
        }

        return enter > leave
            ? null
            : (enter == 0 ? from : new(from.X + (enter * dx), from.Y + (enter * dy)), leave == 1 ? to : new(from.X + (leave * dx), from.Y + (leave * dy)));
    }

    /// <summary>An axis with the values it shows, from one place in the picture to another.</summary>
    private sealed record Scale(ChartAxis Axis, double From, double To, double Start, double End)
    {
        public static Scale Of(ChartAxis axis, IEnumerable<double?> values, double start, double end, bool isAcross)
        {
            var seen = values.OfType<double>().Where(double.IsFinite).Where(value => !axis.IsLog || value > 0).ToList();
            var (low, high) = seen.Count == 0 ? (axis.IsLog ? 1 : -1, axis.IsLog ? 10 : 1) : (seen.Min(), seen.Max());
            if (low == high)
            {
                (low, high) = axis.IsLog ? (low / 2, high * 2) : low == 0 ? (-1, 1) : (low - (Math.Abs(low) / 10), high + (Math.Abs(high) / 10));
            }
            else if (!isAcross && !axis.IsLog)
            {
                // Some room above and below, so that a curve is not on the edge.
                (low, high) = (low - ((high - low) * 0.05), high + ((high - low) * 0.05));
            }

            var (from, to) = (axis.From ?? low, axis.To ?? high);
            if (!(to > from) || (axis.IsLog && !(from > 0)))
            {
                throw new DomainException(axis.IsLog
                    ? $"The range of {axis.Label} has to be above 0 and go up, as it is logarithmic."
                    : $"The range of {axis.Label} has to go up.");
            }

            return new(axis, from, to, start, end);
        }

        public IReadOnlyList<double> Ticks => TicksOf(From, To, Axis.IsLog, About);

        /// <summary>The lines between the powers of ten of a logarithmic axis, at 2 to 9 times each.</summary>
        public IEnumerable<double> Minor
        {
            get
            {
                var decades = Math.Log10(To / From);
                if (!Axis.IsLog || !(decades > 1.3 && decades < 12))
                {
                    return [];
                }

                var first = Math.Floor(Math.Log10(From));
                return Enumerable.Range(0, (int)Math.Ceiling(decades) + 1)
                    .SelectMany(k => Enumerable.Range(2, 8).Select(digit => digit * Math.Pow(10, first + k)))
                    .Where(tick => tick >= From && tick <= To);
            }
        }

        private int About => Math.Max(2, (int)(Math.Abs(End - Start) / (Start < End ? 110 : 60)));

        /// <summary>Where a value is in the picture. Null when it cannot be shown, such as 0 on a logarithmic axis.</summary>
        public double? PlaceOf(double value)
        {
            if (Axis.IsLog && !(value > 0))
            {
                return null;
            }

            var part = Axis.IsLog ? Math.Log(value / From) / Math.Log(To / From) : (value - From) / (To - From);
            return double.IsFinite(part) ? Start + (part * (End - Start)) : null;
        }

        public double At(double value) => PlaceOf(value) ?? Start;

        /// <summary>With as many digits as it takes to tell one line from the next, such as "500 mV" and "1.5 V".</summary>
        public string Text(double value)
        {
            var ticks = Ticks;
            var step = Axis.IsLog || ticks.Count < 2 ? Math.Abs(value) : ticks[1] - ticks[0];
            if (Math.Abs(value) < step * 1e-6)
            {
                value = 0;
            }

            var (scale, prefix) = WithPrefix.Contains(Axis.Unit) ? PrefixOf(value) : (1, "");
            var decimals = step > 0 ? Math.Clamp((int)Math.Ceiling(-Math.Log10(step / scale) - 1e-9), 0, 9) : 0;
            var number = (value / scale).ToString("0." + new string('#', decimals), CultureInfo.InvariantCulture);
            return WithPrefix.Contains(Axis.Unit) ? $"{number} {prefix}{Axis.Unit}" : number;
        }
    }

    private static readonly (double Scale, string Prefix)[] Prefixes =
        [(1e9, "G"), (1e6, "M"), (1e3, "k"), (1, ""), (1e-3, "m"), (1e-6, "µ"), (1e-9, "n"), (1e-12, "p")];

    private static (double Scale, string Prefix) PrefixOf(double value) =>
        value == 0 ? (1, "") : Prefixes.FirstOrDefault(prefix => Math.Abs(value) >= prefix.Scale * 0.9999, Prefixes[^1]);

    /// <summary>
    /// At 1, 2 or 5 times a power of ten. On a logarithmic axis at every power of ten, and between them when there are only a
    /// few: as layout.ts does it in the viewer.
    /// </summary>
    internal static ImmutableArray<double> TicksOf(double from, double to, bool isLog, int about)
    {
        if (isLog && to / from > 20)
        {
            var (first, last) = ((int)Math.Ceiling(Math.Log10(from) - 1e-9), (int)Math.Floor(Math.Log10(to) + 1e-9));
            var every = Math.Max(1, (int)Math.Ceiling((last - first) / (double)about));
            int[] between = last - first < 3 ? [1, 2, 5] : [1];
            var ticks = new List<double>();
            for (var power = first - 1; power <= last; power += every)
            {
                ticks.AddRange(between.Select(digit => double.Parse($"{digit}e{power}", CultureInfo.InvariantCulture)));
            }

            return [.. ticks.Where(tick => tick >= from && tick <= to)];
        }

        var size = StepOf((to - from) / about);
        var linear = new List<double>();
        for (var k = Math.Ceiling((from / size) - 1e-9); k * size <= to + (size * 1e-9); k++)
        {
            linear.Add(double.Parse((k * size).ToString("G12", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture));
        }

        return [.. linear];
    }

    /// <summary>The first of 1, 2 and 5 times a power of ten that is large enough.</summary>
    private static double StepOf(double atLeast)
    {
        var power = Math.Floor(Math.Log10(atLeast));
        return new[] { 1, 2, 5, 10 }.Select(digit => digit * Math.Pow(10, power)).First(step => step >= atLeast * 0.9999);
    }
}
