namespace Manhattan.Domain.Schematics;

/// <summary>
/// A straight wire, horizontal or vertical. It connects to whatever is at its ends, and to whatever ends on it; two wires
/// that only cross are not connected.
/// </summary>
public sealed record Wire
{
    /// <summary>The left or top end.</summary>
    public GridPoint Start { get; }

    public GridPoint End { get; }

    public Wire(GridPoint a, GridPoint b)
    {
        if (a == b || (a.X != b.X && a.Y != b.Y))
        {
            throw new DomainException($"A wire from {a} to {b} is not possible: wires are horizontal or vertical.");
        }

        (Start, End) = a.CompareTo(b) < 0 ? (a, b) : (b, a);
    }

    public bool IsHorizontal => Start.Y == End.Y;

    /// <summary>Whether the point is on the wire, its ends included.</summary>
    public bool Touches(GridPoint point) =>
        point.X >= Start.X && point.X <= End.X && point.Y >= Start.Y && point.Y <= End.Y;

    public Wire MoveBy(GridPoint distance) => new(Start + distance, End + distance);

    /// <summary>The wires along these points; a point given twice in a row counts once.</summary>
    public static IEnumerable<Wire> Along(IReadOnlyList<GridPoint> points) =>
        points.Zip(points.Skip(1)).Where(step => step.First != step.Second).Select(step => new Wire(step.First, step.Second));
}
