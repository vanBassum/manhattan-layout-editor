using System.Collections.Immutable;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;

namespace Manhattan.Domain.Boards;

/// <summary>How a part is mounted on the board: in which package, where, and with which leads bent.</summary>
/// <param name="Rotation">Clockwise in degrees; any angle.</param>
public sealed record BoardPlacement(Footprint Footprint, Point Position, double Rotation = 0)
{
    /// <summary>
    /// Where bent leads end, by pin number. In the footprint's own coordinates, so they go along when the part moves or
    /// turns.
    /// </summary>
    public ImmutableSortedDictionary<string, Point> BentLeads { get; init; } =
        ImmutableSortedDictionary.Create<string, Point>(NaturalOrder.Comparer);

    public IEnumerable<Point> BodyCorners => Footprint.Body.Corners.Select(ToBoard);

    /// <summary>The points between which a lead runs on the board.</summary>
    public (Point Exit, Point End) Lead(string pinNumber)
    {
        var pin = Footprint.Pin(pinNumber);
        var end = BentLeads.TryGetValue(pinNumber, out var bent) ? bent : Footprint.UnbentEnd(pin);
        return (ToBoard(pin.Exit), ToBoard(end));
    }

    public BoardPlacement BendLead(string pinNumber, Point end) =>
        this with { BentLeads = BentLeads.SetItem(pinNumber, (end - Position).Rotate(-Rotation)) };

    /// <summary>The space it takes, with its leads.</summary>
    internal Rect Bounds => Rect.Around(
        [.. BodyCorners, .. Footprint.Pins.Select(pin => Lead(pin.Number).End)])!.Value;

    /// <summary>Where a point of the footprint is on the board.</summary>
    public Point ToBoard(Point point) => Position + point.Rotate(Rotation);
}
