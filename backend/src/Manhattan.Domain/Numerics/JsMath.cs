namespace Manhattan.Domain.Numerics;

/// <summary>
/// JavaScript's Math functions where .NET's give a different answer (main plan §11.2 #1, #11).
/// Math.floor needs no port: <see cref="Math.Floor(double)"/> is the same. What differs is a port that
/// turns <c>Math.floor(k / n)</c> into integer division, which truncates toward zero (§11.2 #12).
/// </summary>
public static class JsMath
{
    /// <summary>
    /// Math.round: halves round toward +infinity (-2.5 gives -2), and a result of zero keeps the sign of
    /// <paramref name="x"/> (-0.4 gives -0). Floor plus a comparison, because Math.Floor(x + 0.5) is wrong
    /// for 0.49999999999999994, whose sum rounds up to 1.
    /// </summary>
    public static double Round(double x)
    {
        if (!double.IsFinite(x)) return x;
        var floor = Math.Floor(x);
        var rounded = x - floor >= 0.5 ? floor + 1 : floor;
        return rounded == 0 && double.IsNegative(x) ? -0.0 : rounded;
    }

    /// <summary>Math.hypot as V8 computes it (builtins math.tq), so it is bit-equal to the editor's.</summary>
    public static double Hypot(params ReadOnlySpan<double> values)
    {
        if (values.Length == 0) return 0;
        var oneIsNaN = false;
        var max = 0.0;
        foreach (var value in values)
        {
            if (double.IsNaN(value))
            {
                oneIsNaN = true;
            }
            else
            {
                var abs = Math.Abs(value);
                if (abs > max) max = abs;
            }
        }
        if (double.IsPositiveInfinity(max)) return double.PositiveInfinity;
        if (oneIsNaN) return double.NaN;
        if (max == 0) return 0;

        // Kahan summation of the squares, each scaled by the largest so none overflows.
        var sum = 0.0;
        var compensation = 0.0;
        foreach (var value in values)
        {
            var n = Math.Abs(value) / max;
            var summand = n * n - compensation;
            var preliminary = sum + summand;
            compensation = preliminary - sum - summand;
            sum = preliminary;
        }
        return Math.Sqrt(sum) * max;
    }
}
