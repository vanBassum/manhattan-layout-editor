using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Which frequencies the curves of a measurement over the time are made of. All values are RMS.</summary>
public sealed record SpectrumResult(
    [property: Description("What was asked for. What is null was chosen by itself.")] SpectrumData Setup,
    [property: Description("One for every trace, in order.")] IReadOnlyList<TraceSpectrum> Traces);

/// <summary>Which part of the measurement its spectrum would be of.</summary>
/// <param name="Setup">As the design has it.</param>
/// <param name="Stretch">Of the first trace that has one. Null when none has, and as long as nothing can be measured.</param>
/// <param name="Problem">Why a trace would have no spectrum.</param>
public sealed record SpectrumSetupView(SpectrumData Setup, SpectrumStretch? Stretch, SpectrumProblem? Problem)
{
    internal static SpectrumSetupView Of(Design design, TransientSetup setup, TransientTime? time)
    {
        var spectrum = design.Bench.Spectrum ?? new();
        if (time is null || !setup.Signals.Any(signal => signal.Waveform is not null))
        {
            return new(SpectrumData.Of(spectrum), null, null);
        }

        var traces = setup.Over(design).Select(trace => spectrum.StretchOf(DrivenCircuit.Of(trace), setup, time)).ToList();
        return new(
            SpectrumData.Of(spectrum),
            traces.Select(trace => trace.Stretch).FirstOrDefault(stretch => stretch is not null),
            traces.Select(trace => trace.Problem).OfType<SpectrumProblem>().MaxBy(problem => problem.Stop ?? 0));
    }
}

/// <summary>A spectrum for who reads all of it, without the curves that it is of.</summary>
public sealed record SpectrumReport(
    int Version,
    [property: Description("What was measured, in s.")] TransientTime Time,
    [property: Description("The parameter of the traces. Null when there is only one.")] SweepAxisValues? Traces,
    [property: Description("What the curves of every trace are of, in order.")] IReadOnlyList<TransientChannel> Readings,
    SpectrumResult Spectrum,
    [property: Description("The traces without an answer that can be trusted.")] IReadOnlyList<FailedTrace> Failed)
{
    internal static SpectrumReport Of(TransientResult result, bool hasValues)
    {
        var spectrum = result.Spectrum!;
        return new(
            result.Version,
            result.Time,
            result.Traces,
            result.Readings,
            hasValues
                ? spectrum
                : spectrum with
                {
                    Traces = [.. spectrum.Traces.Select(trace => trace with { Hertz = [], Curves = [.. trace.Curves.Select(curve => curve is null ? null : curve with { Values = [] })] })],
                },
            result.Failed);
    }
}

/// <param name="Stretch">What part of the trace it is of. Null when there is no spectrum.</param>
/// <param name="Hertz">The frequencies that the curves have values for. Of too many only the highest of every few is there, of each curve.</param>
/// <param name="Problem">Why there is none, or why there is no distortion in it.</param>
public sealed record TraceSpectrum(
    SpectrumStretch? Stretch,
    SpectrumProblem? Problem,
    IReadOnlyList<double> Hertz,
    [property: Description("One for every reading, in order. Null for a power and a current gain, which have no spectrum.")] IReadOnlyList<CurveSpectrum?> Curves,
    IReadOnlyList<string> Warnings)
{
    internal static TraceSpectrum Without(SpectrumProblem problem) => new(null, problem, [], [], []);
}

/// <param name="Values">In the unit of the reading, RMS.</param>
/// <param name="Reference">What dBc is counted from, such as the fundamental. Null when there is nothing but the direct value.</param>
public sealed record CurveSpectrum(
    IReadOnlyList<double> Values,
    [property: Description("The direct voltage or current. It is not in the values.")] double Direct,
    [property: Description("What dBc is counted from. Null when there is nothing but a direct value.")] SpectrumReference? Reference,
    [property: Description("H2 and up, as far as they are in the spectrum. Empty when the signals have more than one frequency.")] IReadOnlyList<Harmonic> Harmonics,
    [property: Description("Total harmonic distortion: H2 to H10 together, of the fundamental. Null when it cannot be told; the trace says why.")] Distortion? Distortion,
    [property: Description("What is less than this can be an error in the calculation, in the unit of the reading, RMS. Null when the accuracy was not checked.")] double? Limit,
    [property: Description("Whether the second half of the stretch has the same distortion as the first. Null when that cannot be told.")] bool? IsSettled,
    [property: Description("The highest ones above the limit, from high to low. They can be harmonics.")] IReadOnlyList<SpectrumPeak> Peaks,
    IReadOnlyList<string> Warnings);

/// <param name="IsSignal">Whether it is at the frequency of the signal. Otherwise it is the highest peak.</param>
public sealed record SpectrumReference(double Hertz, double Rms, bool IsSignal);

/// <param name="Rms">Null when it is below the limit, so that nothing is known but that.</param>
/// <param name="Decibels">In dBc. When it is below the limit this is the limit.</param>
public sealed record Harmonic(int Number, double Hertz, double? Rms, double Decibels)
{
    /// <summary>Said in so many words: a model reads a number in dBc as a value, also where it is only the limit.</summary>
    [Description("Whether it is too small to be told from an error in the calculation. Then decibels is that limit and no value: say \"below\" it.")]
    public bool IsBelowLimit => Rms is null;
}

/// <param name="Percent">When it is below the limit this is the limit.</param>
public sealed record Distortion(double Percent, bool IsBelowLimit);

/// <param name="Harmonic">Which harmonic it is. Null when it is none.</param>
/// <param name="Decibels">In dBc.</param>
public sealed record SpectrumPeak(double Hertz, double Rms, double Decibels, int? Harmonic);

[Description("Which part of a measurement over the time its spectrum is of. What is null is chosen by itself, and that is nearly always right.")]
public sealed record SpectrumData
{
    [Description("How many periods, in which all signals repeat together, from 4 up. Null for at most 20, after the first third of the measurement.")]
    public int? Periods { get; init; }

    [Description("The end of the stretch, in s. Null for the end of the measurement.")]
    public double? EndsAt { get; init; }

    [Description("The highest frequency, in Hz. Null for the tenth harmonic. A higher one needs a smaller max step.")]
    public double? UpTo { get; init; }

    [Description("Null for blackmanHarris, which keeps slow drift out of the harmonics the best. hann: tells two frequencies close to each other apart "
        + "a little better. rectangular: takes the stretch as it is, for when nothing drifts.")]
    public SpectrumWindow? Window { get; init; }

    internal SpectrumSetup ToSetup() => new(Periods, EndsAt, UpTo, Window);

    internal static SpectrumData Of(SpectrumSetup setup) =>
        new() { Periods = setup.Periods, EndsAt = setup.EndsAt, UpTo = setup.UpTo, Window = setup.Window };
}
