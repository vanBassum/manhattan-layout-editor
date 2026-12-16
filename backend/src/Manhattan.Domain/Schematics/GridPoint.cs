using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Schematics;

/// <summary>
/// A point or a distance in the schematic, in steps of its grid (0.1 inch). Pins, wires and labels are always on the
/// grid, so whether two of them touch is exact.
/// </summary>
public readonly record struct GridPoint(int X, int Y) : IComparable<GridPoint>
{
    public static GridPoint operator +(GridPoint a, GridPoint b) => new(a.X + b.X, a.Y + b.Y);

    public static GridPoint operator -(GridPoint a, GridPoint b) => new(a.X - b.X, a.Y - b.Y);

    public static implicit operator Point(GridPoint point) => new(point.X, point.Y);

    public int CompareTo(GridPoint other) => (X, Y).CompareTo((other.X, other.Y));

    public override string ToString() => $"({X}, {Y})";
}
