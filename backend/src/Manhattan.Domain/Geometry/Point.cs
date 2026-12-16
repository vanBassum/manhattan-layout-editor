namespace Manhattan.Domain.Geometry;

/// <summary>A point or a distance, x to the right and y down.</summary>
public readonly record struct Point(double X, double Y)
{
    public static Point operator +(Point a, Point b) => new(a.X + b.X, a.Y + b.Y);

    public static Point operator -(Point a, Point b) => new(a.X - b.X, a.Y - b.Y);

    public static Point operator *(Point a, double factor) => new(a.X * factor, a.Y * factor);

    public bool IsFinite => double.IsFinite(X) && double.IsFinite(Y);

    public double DistanceTo(Point other) => Math.Sqrt(((other.X - X) * (other.X - X)) + ((other.Y - Y) * (other.Y - Y)));

    /// <summary>Turned clockwise around the origin. Quarter turns are exact.</summary>
    public Point Rotate(double degrees)
    {
        switch (((degrees % 360) + 360) % 360)
        {
            case 0: return this;
            case 90: return new(-Y, X);
            case 180: return new(-X, -Y);
            case 270: return new(Y, -X);
        }

        var (sin, cos) = Math.SinCos(degrees * Math.PI / 180);
        return new((X * cos) - (Y * sin), (X * sin) + (Y * cos));
    }
}
