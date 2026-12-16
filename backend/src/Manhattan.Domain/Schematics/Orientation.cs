using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Schematics;

/// <summary>Clockwise, in degrees.</summary>
public enum Turn
{
    None = 0,
    Quarter = 90,
    Half = 180,
    ThreeQuarter = 270,
}

/// <summary>How a symbol is turned: first mirrored left to right, then rotated.</summary>
public readonly record struct Orientation(Turn Rotation, bool Mirrored = false)
{
    public Point Apply(Point point) =>
        (Mirrored ? point with { X = -point.X } : point).Rotate((int)Rotation);

    public GridPoint Apply(GridPoint point)
    {
        var turned = Apply((Point)point);
        return new((int)turned.X, (int)turned.Y);
    }

    public Direction Apply(Direction direction) => Apply(direction.Step()).AsDirection();
}
