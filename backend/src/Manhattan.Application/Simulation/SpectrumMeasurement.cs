using System.Globalization;
using Manhattan.Application.Spectra;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>The spectrum of every curve of a trace, with what is known about how far it can be trusted.</summary>
internal static class SpectrumMeasurement
{
    /// <summary>Of a curve. Of more the highest of every few is given, so no peak is ever lost.</summary>
    private const int MostValues = 5_000;

    private const int MostPeaks = 10;

    /// <summary>The error of half the step is a quarter of that of the step, so the difference is three quarters of it.</summary>
    private const double ErrorOfDifference = 4.0 / 3;

    /// <summary>Of the highest frequency: what calculating with sixteen digits costs.</summary>
    private const double Digits = 1e-14;

    /// <summary>A distortion that changes less than this part of itself has settled.</summary>
    private const double SettledPart = 1e-3;

    /// <summary>A distortion that is not held against a limit has settled when it changes less than this.</summary>
    private const double SettledWithoutLimit = 1e-5;

    /// <summary>What is out of sight is worth telling from this part of the fundamental.</summary>
    private const double BeyondPart = 1e-3;

    /// <param name="curves">With their unit, at every step.</param>
    /// <param name="stricter">The same curves, calculated with smaller steps. Null when that was not done.</param>
    public static TraceSpectrum Of(
        SpectrumSetup asked,
        DrivenCircuit driven,
        TransientSetup setup,
        TransientTime time,
        (string Unit, double?[] Values)[] curves,
        double[] seconds,
        (double[] Seconds, double?[][] Curves)? stricter)
    {
        var (stretch, problem) = asked.StretchOf(driven, setup, time);
        if (stretch is null)
        {
            return TraceSpectrum.Without(problem!);
        }

        // The last step is at the end of the measurement, give or take the last digit.
        stretch = stretch with { To = Math.Min(stretch.To, seconds[^1]) };
        var top = SpectrumSetup.HighestHarmonic * stretch.Tones.DefaultIfEmpty(0).Max();
        List<string> warnings = [];
        if (stretch.Periods is null)
        {
            warnings.Add("No signal repeats, so nothing says how long a period is. A level can be 0.8 dB too low, and there are no harmonics.");
        }
        else if (stretch.Periods < SpectrumSetup.EnoughPeriods)
        {
            warnings.Add($"It is of {stretch.Periods} periods only. From {SpectrumSetup.EnoughPeriods} on it tells more surely whether the circuit has settled.");
        }

        if (stretch.Tones.Count == 1 && stretch.UpTo < top * (1 - 1e-6))
        {
            problem = new(
                $"The distortion needs every harmonic up to H{SpectrumSetup.HighestHarmonic}, at {Quantity.Text(top, "Hz")}. This goes up to {Quantity.Text(stretch.UpTo, "Hz")}.",
                MaxStep: asked.UpTo is null ? SpectrumSetup.StepFor(top) : null);
        }

        Spectrum?[] spectra = [.. curves.Select(curve => curve.Unit is "V" or "A" && !Array.Exists(curve.Values, value => value is null)
            ? SpectrumOf(stretch, seconds, Known(curve.Values), stretch.From, stretch.To)
            : null)];
        var places = PlacesOf([.. spectra.OfType<Spectrum>().Select(spectrum => spectrum.Rms)]);
        return new(
            stretch,
            problem,
            [.. places.Select(place => Short(place * stretch.Spacing))],
            [
                .. spectra.Index().Select(spectrum => spectrum.Item is null
                    ? null
                    : Of(
                        stretch,
                        spectrum.Item,
                        places,
                        time.MaxStep,
                        curves[spectrum.Index].Unit,
                        seconds,
                        Known(curves[spectrum.Index].Values),
                        stricter is { } other ? (other.Seconds, Known(other.Curves[spectrum.Index])) : null)),
            ],
            warnings);

        static double[] Known(double?[] values) => Array.ConvertAll(values, value => value!.Value);
    }

    private static Spectrum SpectrumOf(SpectrumStretch stretch, double[] seconds, double[] values, double from, double to) =>
        Spectrum.Of(seconds, values, from, Math.Min(to, seconds[^1]), stretch.UpTo, stretch.Window);

    private static CurveSpectrum Of(
        SpectrumStretch stretch,
        Spectrum spectrum,
        int[] places,
        double maxStep,
        string unit,
        double[] seconds,
        double[] values,
        (double[] Seconds, double[] Values)? stricter)
    {
        var tones = stretch.Tones.Select(PlaceOf).Where(place => place < spectrum.Rms.Length).ToList();
        var limit = stricter is { } other ? LimitOf(spectrum, SpectrumOf(stretch, other.Seconds, other.Values, stretch.From, stretch.To), tones, stretch.Window) : (double?)null;
        var least = Math.Max(limit ?? 0, spectrum.Rms.Max() * Digits);
        var reference = ReferenceOf(spectrum, tones, least);

        // Harmonics are of the signal, also when something else is higher.
        var set = reference is { IsSignal: true } && tones.Count == 1 ? HarmonicSet.Of(spectrum, tones[0], SpectrumSetup.HighestHarmonic) : null;
        var distortion = set is { Rms.Length: SpectrumSetup.HighestHarmonic } ? DistortionOf(set, least) : null;
        var (isSettled, settling) = distortion is null ? (null, null) : SettledOf(limit is null ? SettledWithoutLimit : ErrorOf(set!, least));
        List<string> warnings = [];
        if (settling is not null)
        {
            warnings.Add(settling);
        }

        if (reference is not null && spectrum.Beyond > Math.Max(LeastBeyond(reference.Rms), set?.Distortion * reference.Rms ?? 0))
        {
            warnings.Add($"There is {Quantity.Text(spectrum.Beyond, unit)} RMS above {Quantity.Text(stretch.UpTo, "Hz")}, which is not in sight. The circuit can be oscillating.");
        }

        return new(
            [.. places.Select(place => Short(spectrum.Rms[place]))],
            Short(spectrum.Direct),
            reference,
            [
                .. (set?.Rms ?? []).Index().Skip(1).Select(harmonic => new Harmonic(
                    harmonic.Index + 1,
                    Short((harmonic.Index + 1) * tones[0] * spectrum.Spacing),
                    harmonic.Item > least ? Short(harmonic.Item) : null,
                    Decibels(Math.Max(harmonic.Item, least), reference!.Rms))),
            ],
            distortion,
            limit is null ? null : Short(least),
            isSettled,
            PeaksOf(spectrum, tones, least, reference),
            warnings);

        int PlaceOf(double hertz) => (int)Math.Round(hertz / stretch.Spacing);

        // A straight line from step to step is not a sine: the rest of it is far above what is looked at.
        double LeastBeyond(double rms) => rms * Math.Max(BeyondPart, Math.Pow(Math.PI * maxStep * stretch.Tones.DefaultIfEmpty(0).Max(), 2));

        (bool? IsSettled, string? Warning) SettledOf(double error)
        {
            var (half, period) = (stretch.Periods!.Value / 2, (stretch.To - stretch.From) / stretch.Periods.Value);
            if (half < SpectrumSetup.LeastPeriods)
            {
                return (null, null);
            }

            var (before, after) = (In(stretch.From, stretch.From + (half * period)), In(stretch.To - (half * period), stretch.To));
            return Math.Abs(after - before) <= Math.Max(error, SettledPart * after)
                ? (true, null)
                : (false, $"Not settled: THD still goes from {Percent(before)} to {Percent(after)}. Use a later Stop to see where it ends.");

            double In(double from, double to) =>
                HarmonicSet.Of(SpectrumOf(stretch, seconds, values, from, to), half * tones[0] / stretch.Periods.Value, SpectrumSetup.HighestHarmonic).Distortion;
        }
    }

    /// <summary>The largest difference anywhere but at the signals: how well their own level is known is another question.</summary>
    private static double LimitOf(Spectrum spectrum, Spectrum stricter, List<int> tones, SpectrumWindow window)
    {
        var (reach, largest) = (WindowFunction.ReachOf(window), 0.0);
        for (var place = reach + 1; place < Math.Min(spectrum.Rms.Length, stricter.Rms.Length); place++)
        {
            if (!tones.Exists(tone => Math.Abs(tone - place) <= reach))
            {
                largest = Math.Max(largest, Math.Abs(spectrum.Rms[place] - stricter.Rms[place]));
            }
        }

        return largest * ErrorOfDifference;
    }

    private static SpectrumReference? ReferenceOf(Spectrum spectrum, List<int> tones, double least)
    {
        var signal = tones.Where(tone => spectrum.Rms[tone] > least).Select(tone => (int?)tone).MaxBy(tone => spectrum.Rms[tone!.Value]);
        var place = signal ?? Array.IndexOf(spectrum.Rms, spectrum.Rms.Max());
        return spectrum.Rms[place] > least ? new(Short(place * spectrum.Spacing), Short(spectrum.Rms[place]), signal is not null) : null;
    }

    private static Distortion DistortionOf(HarmonicSet set, double least)
    {
        var error = ErrorOf(set, least);
        return new(Short(100 * Math.Max(set.Distortion, error)), set.Distortion <= error);
    }

    /// <summary>What every harmonic can be off at the same time, as a part of the fundamental.</summary>
    private static double ErrorOf(HarmonicSet set, double least) => Math.Sqrt(set.Rms.Length - 1) * least / set.Rms[0];

    private static IReadOnlyList<SpectrumPeak> PeaksOf(Spectrum spectrum, List<int> tones, double least, SpectrumReference? reference) =>
        reference is null
            ? []
            :
            [
                .. Enumerable.Range(1, spectrum.Rms.Length - 1)
                    .Where(place => spectrum.Rms[place] > least
                        && spectrum.Rms[place] >= spectrum.Rms[place - 1]
                        && (place == spectrum.Rms.Length - 1 || spectrum.Rms[place] > spectrum.Rms[place + 1]))
                    .OrderByDescending(place => spectrum.Rms[place])
                    .Take(MostPeaks)
                    .Select(place => new SpectrumPeak(
                        Short(place * spectrum.Spacing),
                        Short(spectrum.Rms[place]),
                        Decibels(spectrum.Rms[place], reference.Rms),
                        tones.Count == 1 && place % tones[0] == 0 ? place / tones[0] : null)),
            ];

    /// <summary>All but the first, which is the direct value. Of too many the highest of every few, of each curve.</summary>
    private static int[] PlacesOf(double[][] curves)
    {
        var count = curves.Length == 0 ? 0 : curves.Min(values => values.Length) - 1;
        return
        [
            .. Enumerable.Range(1, count)
                .Chunk(Math.Max(1, (int)Math.Ceiling((double)count / MostValues)))
                .SelectMany(places => curves.Select(values => places.MaxBy(place => values[place])).Distinct().Order()),
        ];
    }

    private static double Decibels(double value, double reference) => Math.Round(20 * Math.Log10(value / reference), 3);

    private static string Percent(double part) => string.Create(CultureInfo.InvariantCulture, $"{100 * part:G4}%");

    private static double Short(double value) => OperatingPointReadings.Short(value);
}
