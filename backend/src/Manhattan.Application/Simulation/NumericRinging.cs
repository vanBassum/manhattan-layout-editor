namespace Manhattan.Application.Simulation;

/// <summary>
/// A curve that turns around at every step. A circuit cannot do that, as there are always steps enough to see it move. It is the
/// trapezoidal rule, that goes back and forth around the right answer after something was switched.
/// </summary>
/// <param name="From">In s.</param>
/// <param name="To">In s.</param>
/// <param name="Size">How far it goes back and forth at the most.</param>
internal sealed record NumericRinging(double From, double To, double Size)
{
    /// <summary>In a row. By chance, or around a sudden change, there are only a few.</summary>
    private const int Turns = 50;

    /// <summary>Of how far the curve goes. The rule always goes back and forth a little, where nobody can see it.</summary>
    private const double VisiblePart = 0.001;

    /// <param name="least">Less than this is no movement, but the rounding of the simulator.</param>
    /// <returns>The longest one that can be seen. Null when there is none.</returns>
    public static NumericRinging? In(double[] seconds, double[] curve, double least)
    {
        least = Math.Max(least, VisiblePart * (curve.Max() - curve.Min()));
        NumericRinging? longest = null;
        var (first, size, most) = (0, 0.0, 0);
        for (var k = 2; k <= curve.Length; k++)
        {
            var (before, now) = (curve[k - 1] - curve[k - 2], k < curve.Length ? curve[k] - curve[k - 1] : 0);
            if (before * now < 0 && Math.Abs(now) > least && Math.Abs(before) > least)
            {
                size = Math.Max(size, Math.Abs(now));
                continue;
            }

            if (k - first > Math.Max(Turns, most))
            {
                (longest, most) = (new(seconds[first], seconds[k - 1], size), k - first);
            }

            (first, size) = (k - 1, 0);
        }

        return longest;
    }
}
