namespace Manhattan.Domain.Geometry;

/// <summary>An upright rectangle by its top left corner and size.</summary>
public readonly record struct Rect(double X, double Y, double Width, double Height)
{
    /// <summary>Sums like 10.16 + 12.7 are not exact; edges closer than this are the same edge.</summary>
    internal const double Tolerance = 1e-6;

    public double Right => X + Width;

    public double Bottom => Y + Height;

    public IEnumerable<Point> Corners => [new(X, Y), new(Right, Y), new(Right, Bottom), new(X, Bottom)];

    public Rect MoveBy(Point distance) => this with { X = X + distance.X, Y = Y + distance.Y };

    public Rect Inflate(double margin) =>
        new(X - margin, Y - margin, Width + (2 * margin), Height + (2 * margin));

    /// <summary>Whether the two share area. Sharing an edge is not overlapping.</summary>
    public bool Overlaps(Rect other) =>
        X < other.Right - Tolerance && other.X < Right - Tolerance &&
        Y < other.Bottom - Tolerance && other.Y < Bottom - Tolerance;

    /// <summary>The smallest rectangle around all points; null without points.</summary>
    public static Rect? Around(IEnumerable<Point> points)
    {
        var all = points.ToList();
        if (all.Count == 0)
        {
            return null;
        }

        var (left, top) = (all.Min(p => p.X), all.Min(p => p.Y));
        return new Rect(left, top, all.Max(p => p.X) - left, all.Max(p => p.Y) - top);
    }
}
