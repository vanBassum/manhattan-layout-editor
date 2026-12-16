using Manhattan.Domain;
using Manhattan.Domain.Geometry;

namespace Manhattan.Application;

/// <summary>Points and rectangles as lists of numbers, the way they go in and out.</summary>
internal static class Numbers
{
    /// <summary>Without the noise of sums like 0.1 + 0.2. Finer than any tolerance of the rules.</summary>
    public static double Round(double value) => Math.Round(value, 6);

    public static double[] Of(Point point) => [Round(point.X), Round(point.Y)];

    public static double[] Of(Rect rect) => [Round(rect.X), Round(rect.Y), Round(rect.Width), Round(rect.Height)];

    public static Point Point(double[] numbers) => numbers is [var x, var y]
        ? new(x, y)
        : throw new DomainException($"A point is two numbers, [x, y]; not {numbers.Length}.");

    public static Rect Rect(double[] numbers) => numbers is [var x, var y, var width, var height]
        ? new(x, y, width, height)
        : throw new DomainException($"A rectangle is four numbers, [x, y, width, height]; not {numbers.Length}.");
}
