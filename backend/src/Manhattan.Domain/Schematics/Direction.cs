namespace Manhattan.Domain.Schematics;

public enum Direction
{
    Right,
    Down,
    Left,
    Up,
}

public static class Directions
{
    public static GridPoint Step(this Direction direction) => direction switch
    {
        Direction.Right => new(1, 0),
        Direction.Down => new(0, 1),
        Direction.Left => new(-1, 0),
        Direction.Up => new(0, -1),
        _ => throw new ArgumentOutOfRangeException(nameof(direction)),
    };

    public static Direction Turned(this Direction direction, Turn turn) => new Orientation(turn).Apply(direction);

    internal static Direction AsDirection(this GridPoint step) =>
        step.X != 0 ? (step.X > 0 ? Direction.Right : Direction.Left) : (step.Y > 0 ? Direction.Down : Direction.Up);
}
