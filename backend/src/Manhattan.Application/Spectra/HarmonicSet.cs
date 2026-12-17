namespace Manhattan.Application.Spectra;

/// <summary>A signal and its multiples in a spectrum.</summary>
/// <param name="Rms">Of every harmonic, the fundamental first.</param>
internal sealed record HarmonicSet(double[] Rms)
{
    /// <summary>All harmonics together, as a part of the fundamental.</summary>
    public double Distortion => Math.Sqrt(Rms.Skip(1).Sum(value => value * value)) / Rms[0];

    /// <param name="periods">How many periods of the fundamental the spectrum is of.</param>
    /// <param name="highest">The highest harmonic.</param>
    /// <returns>As many as there are in the spectrum.</returns>
    public static HarmonicSet Of(Spectrum spectrum, int periods, int highest) =>
        new([.. Enumerable.Range(1, highest).Select(number => number * periods).TakeWhile(place => place < spectrum.Rms.Length).Select(place => spectrum.Rms[place])]);
}
