using System.Collections.Immutable;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Drawings;

/// <summary>Draws a board from above, in mm. The copper is what is left of it after cutting.</summary>
internal static class BoardDrawing
{
    private const double OutlineWidth = 0.08;
    private const double LeadEndRadius = 0.5;

    public static Drawing Of(Design design)
    {
        var leads = design.AnalyzeBoard().Leads.ToLookup(lead => lead.Pin.Part);
        var parts = design.Parts.Values.Where(part => part.BoardPlacement is not null).ToList();
        return Drawing.Of(
        [
            // The pads lie on top of a plane.
            .. design.Board.Islands.Values.OrderByDescending(island => island.IsPlane)
                .SelectMany(island => Copper(island, design.Board.Isolation).Showing(net: island.Net)).On(Layer.Copper),
            .. NetNames(design.Board, parts, leads).On(Layer.NetNames),
            .. parts.SelectMany(part => Leads(leads[part.Reference]).Showing(part.Reference)).On(Layer.Leads),
            .. parts.SelectMany(part => Body(part.BoardPlacement!).Showing(part.Reference)).On(Layer.Components),
            .. parts.SelectMany(part => LeadEnds(part, leads[part.Reference]).Showing(part.Reference)).On(Layer.Leads),
            .. parts.SelectMany(part => Text(part).Showing(part.Reference)),
        ]);
    }

    private static IEnumerable<DrawingItem> Copper(Island island, double isolation)
    {
        var outline = island.Copper(isolation).Outline();
        if (outline.Count == 0)
        {
            // Nothing is left of it: show where it was meant to be.
            return island.Rects.Select(rect => Filled(rect.Corners) with { Stroke = Ink.Problem, StrokeWidth = 0.15 });
        }

        var copper = new PathItem([.. outline.Select(loop => loop.ToImmutableArray())], Closed: true)
        {
            Fill = island.IsPlane ? Ink.PlaneCopper : Ink.Copper,
        };

        // The edge of a pad shows against the plane under it.
        return island.IsPlane ? [copper] : [.. island.Rects.Select(rect => Filled(rect.Corners, Ink.Background)), copper];
    }

    /// <summary>The name of every net in a corner of its island, if possible one that no part covers.</summary>
    private static IEnumerable<DrawingItem> NetNames(Board board, IReadOnlyCollection<Part> parts, ILookup<string, Lead> leads)
    {
        const double size = 1.1;
        var covered = parts.Select(part => Rect.Around(part.BoardPlacement!.BodyCorners)!.Value)
            .Concat(leads.SelectMany(part => part).Select(lead => Rect.Around([lead.Exit, lead.End])!.Value.Inflate(LeadEndRadius)))
            .ToList();
        foreach (var island in board.Islands.Values)
        {
            var width = TextItem.WidthOf(island.Net, size);
            var corners = island.Rects.OrderByDescending(rect => rect.Width * rect.Height)
                .Select(rect => rect.Inflate(-0.5))
                .SelectMany(inside => new Rect[]
                {
                    new(inside.X, inside.Y, width, size),
                    new(inside.Right - width, inside.Y, width, size),
                    new(inside.X, inside.Bottom - size, width, size),
                    new(inside.Right - width, inside.Bottom - size, width, size),
                })
                .ToList();
            var spot = corners.Find(corner => !covered.Exists(corner.Overlaps)) is { Width: > 0 } free ? free : corners[0];
            yield return new TextItem(new(spot.X, spot.Bottom - (size * 0.15)), island.Net, size, Ink.CopperText) { Net = island.Net };
        }
    }

    private static IEnumerable<DrawingItem> Leads(IEnumerable<Lead> leads) =>
        leads.Where(lead => lead.Length > 0)
            .Select(lead => new PathItem([[lead.Exit, lead.End]]) { Stroke = Ink.Lead, StrokeWidth = 0.4, Net = lead.Net });

    /// <summary>A dot where each lead ends, in the colour of what it connects to. That of pin 1 is square.</summary>
    private static IEnumerable<DrawingItem> LeadEnds(Part part, IEnumerable<Lead> leads)
    {
        var pins = part.Definition.Pins;
        var showNames = pins.Length > 2 || pins.Any(pin => pin.Name is not null);
        foreach (var lead in leads)
        {
            var ink = lead.Status switch
            {
                LeadStatus.Connected => Ink.Good,
                LeadStatus.Unused => Ink.Unused,
                _ => Ink.Problem,
            };
            yield return lead.Pin.Number == "1"
                ? Filled(new Rect(lead.End.X - LeadEndRadius, lead.End.Y - LeadEndRadius, 2 * LeadEndRadius, 2 * LeadEndRadius).Corners, ink) with { Net = lead.Net }
                : new CircleItem(lead.End, LeadEndRadius) { Fill = ink, Net = lead.Net };

            if (!showNames)
            {
                continue;
            }

            // A short name fits in the dot; a longer one goes on where the lead ends.
            var name = pins.First(pin => pin.Number == lead.Pin.Number).Name ?? lead.Pin.Number;
            var onward = lead.Length > 0 ? (lead.End - lead.Exit) * (1.1 / lead.Length) : new Point(0, 1.1);
            yield return name.Length <= 2
                ? new TextItem(lead.End + new Point(0, 0.26), name, 0.72, Ink.BodyText, TextAnchor.Middle) { Net = lead.Net }
                : new TextItem(lead.End + onward + new Point(0, 0.3), name, 0.8, Ink.Text, TextAnchor.Middle) { Net = lead.Net };
        }
    }

    private static IEnumerable<DrawingItem> Body(BoardPlacement placement)
    {
        var body = placement.Footprint.Body;
        var center = new Point(body.X + (body.Width / 2), body.Y + (body.Height / 2));
        PathItem Block(IEnumerable<Point> corners, Ink ink) =>
            Filled(corners.Select(placement.ToBoard), ink) with { Stroke = Ink.Symbol, StrokeWidth = OutlineWidth };
        CircleItem Round(Point middle, double radius, Ink ink) =>
            new(placement.ToBoard(middle), radius) { Fill = ink, Stroke = Ink.Symbol, StrokeWidth = OutlineWidth };

        return placement.Footprint.Shape switch
        {
            PackageShape.Axial => [Block(body.Corners, Ink.LightBody)],
            PackageShape.Can => [Round(center, body.Width / 2, Ink.BlueBody)],
            PackageShape.Chip => [Block(body.Corners, Ink.DarkBody)],
            PackageShape.To92 => [Block(RoundWithFlatFace(body), Ink.DarkBody)],
            PackageShape.PowerTab =>
            [
                Block(body.Corners, Ink.DarkBody),
                Block((body with { Height = body.Height * 0.25 }).Corners, Ink.Metal),
            ],
            PackageShape.Dip => [Block(body.Corners, Ink.DarkBody), Round(new(center.X, body.Y + 0.8), 0.45, Ink.Metal)],
            PackageShape.Trimmer => [Block(body.Corners, Ink.BlueBody), Round(new(body.Right - 1.6, center.Y), 1.1, Ink.Metal)],
            _ => [Block(body.Corners, Ink.BlueBody)],
        };
    }

    /// <summary>A circle around the leads, cut off by the flat face at the bottom of the body.</summary>
    private static IEnumerable<Point> RoundWithFlatFace(Rect body)
    {
        const int steps = 32;
        var radius = Math.Min(body.Width / 2, -body.Y);
        var faceAngle = Math.Asin(Math.Min(1, body.Bottom / radius));
        var sweep = Math.PI + (2 * faceAngle);
        return Enumerable.Range(0, steps + 1).Select(k =>
        {
            var (sin, cos) = Math.SinCos(faceAngle - (sweep * k / steps));
            return new Point(radius * cos, radius * sin);
        });
    }

    private static IEnumerable<DrawingItem> Text(Part part)
    {
        var body = Rect.Around(part.BoardPlacement!.BodyCorners)!.Value;
        var middle = body.X + (body.Width / 2);
        var center = body.Y + (body.Height / 2);
        var size = Math.Min(1.2, Math.Min(body.Width, body.Height) * 0.7);
        var fits = body.Height >= 2.6 && TextItem.WidthOf(part.Value, 0.9) <= body.Width - 0.2;
        yield return new TextItem(
            new(middle, center + (part.Value.Length > 0 && fits ? -0.1 : size * 0.36)), part.Reference, size, Ink.BodyText, TextAnchor.Middle)
        {
            Layer = Layer.References,
        };
        if (part.Value.Length > 0)
        {
            var (baseline, ink) = fits ? (center + 1, Ink.BodyText) : (body.Bottom + 1, Ink.Text);
            yield return new TextItem(new(middle, baseline), part.Value, 0.9, ink, TextAnchor.Middle) { Layer = Layer.Values };
        }
    }

    private static PathItem Filled(IEnumerable<Point> corners, Ink? ink = null) => new([[.. corners]], Closed: true) { Fill = ink };
}
