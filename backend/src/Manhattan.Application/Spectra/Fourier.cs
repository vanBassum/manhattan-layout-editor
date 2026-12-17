using System.Numerics;

namespace Manhattan.Application.Spectra;

/// <summary>Which frequencies a row of samples is made of.</summary>
internal static class Fourier
{
    /// <summary>In place: every sample becomes the part of one frequency, from 0 up. There is no scale in it.</summary>
    /// <param name="values">Their number is a power of 2.</param>
    public static void Transform(Complex[] values)
    {
        var count = values.Length;
        for (int k = 1, reversed = 0; k < count; k++)
        {
            var bit = count >> 1;
            for (; (reversed & bit) != 0; bit >>= 1)
            {
                reversed ^= bit;
            }

            reversed ^= bit;
            if (k < reversed)
            {
                (values[k], values[reversed]) = (values[reversed], values[k]);
            }
        }

        var turns = new Complex[count / 2];
        for (var k = 0; k < turns.Length; k++)
        {
            var (sine, cosine) = Math.SinCos(-2 * Math.PI * k / count);
            turns[k] = new(cosine, sine);
        }

        for (var length = 2; length <= count; length <<= 1)
        {
            var (half, step) = (length / 2, count / length);
            for (var start = 0; start < count; start += length)
            {
                for (var k = 0; k < half; k++)
                {
                    var (first, second) = (values[start + k], values[start + k + half] * turns[k * step]);
                    (values[start + k], values[start + k + half]) = (first + second, first - second);
                }
            }
        }
    }
}
