using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Spectra;

/// <summary>How much every sample counts, so that a stretch fits to itself when it is repeated.</summary>
internal static class WindowFunction
{
    private static readonly double[] BlackmanHarris = [0.35875, -0.48829, 0.14128, -0.01168];

    private static readonly double[] Hann = [0.5, -0.5];

    private static readonly double[] Rectangular = [1];

    /// <param name="part">How far in the stretch, from 0 to 1.</param>
    public static double At(SpectrumWindow window, double part)
    {
        var (terms, sum) = (TermsOf(window), 0.0);
        for (var k = 0; k < terms.Length; k++)
        {
            sum += terms[k] * Math.Cos(2 * Math.PI * k * part);
        }

        return sum;
    }

    /// <summary>How many frequencies on each side of one also have a part of it.</summary>
    public static int ReachOf(SpectrumWindow window) => TermsOf(window).Length - 1;

    /// <summary>How much more one frequency and the neighbours that have a part of it are worth together than it alone, as a power.</summary>
    public static double SpreadOf(SpectrumWindow window)
    {
        var terms = TermsOf(window);
        return 1 + (terms.Skip(1).Sum(term => term * term) / 2 / (terms[0] * terms[0]));
    }

    private static double[] TermsOf(SpectrumWindow window) => window switch
    {
        SpectrumWindow.BlackmanHarris => BlackmanHarris,
        SpectrumWindow.Hann => Hann,
        _ => Rectangular,
    };
}
