using System.Collections.Immutable;
using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Boards;

/// <summary>
/// The copper of one net: everything its rectangles cover, in mm. Islands lie against each other; the cut that isolates
/// them runs along their shared edge and takes half its width from each.
/// </summary>
public sealed record Island
{
    public string Net { get; }

    public ImmutableArray<Rect> Rects { get; }

    /// <summary>Whether this is the board itself, with the other islands as pads glued on top of it.</summary>
    public bool IsPlane { get; }

    public Island(string net, ImmutableArray<Rect> rects, bool isPlane = false)
    {
        if (rects.IsDefaultOrEmpty)
        {
            throw new DomainException($"The island of {net} needs at least one rectangle.");
        }

        if (rects.Any(r => !double.IsFinite(r.X + r.Y + r.Right + r.Bottom) || r is not { Width: > 0, Height: > 0 }))
        {
            throw new DomainException($"Every rectangle of the island of {net} needs a width and a height above 0.");
        }

        (Net, Rects, IsPlane) = (net, rects, isPlane);
    }

    /// <summary>The copper that is left when a cut of this width has been made all around.</summary>
    public Region Copper(double isolation) => Region.Union(Rects).Shrink(isolation / 2);

    public Island MoveBy(Point distance) => new(Net, [.. Rects.Select(rect => rect.MoveBy(distance))], IsPlane);

    internal Island Rename(string net) => new(net, Rects, IsPlane);

    internal bool Overlaps(Island other) => Rects.Any(rect => other.Rects.Any(rect.Overlaps));
}
