using System.Globalization;

namespace Manhattan.Domain.Simulation;

/// <summary>How the ends of the stretch that a spectrum is of are made to fit together.</summary>
public enum SpectrumWindow
{
    /// <summary>Keeps what slowly drifts out of the harmonics the best.</summary>
    BlackmanHarris,

    /// <summary>Tells two frequencies close to each other apart a little better.</summary>
    Hann,

    /// <summary>Takes the stretch as it is. Only right when nothing drifts.</summary>
    Rectangular,
}

/// <summary>Which part of a measurement over the time its spectrum is of. What is null is chosen by itself.</summary>
/// <param name="Periods">How many periods, in which all signals repeat together.</param>
/// <param name="EndsAt">In s. Null for the end of the measurement.</param>
/// <param name="UpTo">The highest frequency, in Hz. Null for the tenth harmonic.</param>
public sealed record SpectrumSetup(int? Periods = null, double? EndsAt = null, double? UpTo = null, SpectrumWindow? Window = null)
{
    /// <summary>With fewer the fundamental runs into the direct voltage and into its own harmonics.</summary>
    public const int LeastPeriods = 4;

    /// <summary>With fewer it cannot be told well whether the circuit has settled.</summary>
    public const int EnoughPeriods = 10;

    /// <summary>Up to where the harmonics go that distortion is made of.</summary>
    public const int HighestHarmonic = 10;

    private const int MostPeriods = 10_000;

    private const int PeriodsByItself = 20;

    /// <summary>The first part of a measurement is the circuit settling.</summary>
    private const double SettlingPart = 1.0 / 3;

    private const double Rounding = 1e-9;

    /// <summary>Refuses what can never be right, whatever is measured.</summary>
    public void Check()
    {
        if (Periods is { } periods && periods is < LeastPeriods or > MostPeriods)
        {
            throw new DomainException($"A spectrum is of {LeastPeriods} to {MostPeriods:N0} periods.");
        }

        if (EndsAt is { } end && !(end > 0 && double.IsFinite(end)))
        {
            throw new DomainException("The stretch that a spectrum is of ends after 0.");
        }

        if (UpTo is { } top && !(top > 0 && double.IsFinite(top)))
        {
            throw new DomainException("The highest frequency of a spectrum has to be above 0.");
        }
    }

    /// <summary>The stretch of one trace. It is always of whole periods, so that nothing leaks from one frequency into another.</summary>
    /// <param name="driven">The trace.</param>
    /// <param name="setup">How it is measured.</param>
    /// <param name="time">The same, with nothing left to choose.</param>
    /// <returns>Either the stretch or why there is none.</returns>
    public (SpectrumStretch? Stretch, SpectrumProblem? Problem) StretchOf(DrivenCircuit driven, TransientSetup setup, TransientTime time)
    {
        var (tones, window) = (driven.Frequencies, Window ?? SpectrumWindow.BlackmanHarris);
        var (end, earliest) = (EndsAt ?? time.Stop, Math.Max(time.Start, driven.Delay));
        if (end > time.Stop * (1 + Rounding))
        {
            return (null, new($"The spectrum ends at {Quantity.Text(end, "s")}, and the measurement before that, at {Quantity.Text(time.Stop, "s")}.", Stop: end));
        }

        var settled = Math.Max(time.Start, driven.Delay + ((end - driven.Delay) * SettlingPart));
        var top = 1 / (TransientSetup.LeastStepsPerCycle * time.MaxStep);
        if (UpTo > top * (1 + Rounding))
        {
            return (null, new(
                $"A spectrum up to {Quantity.Text(UpTo.Value, "Hz")} needs {TransientSetup.LeastStepsPerCycle} steps in a period of that. Make Max step at most {Quantity.Text(StepFor(UpTo.Value), "s")}.",
                MaxStep: StepFor(UpTo.Value)));
        }

        if (tones.Count == 0)
        {
            return settled < end
                ? (new(earliest, settled, end, null, tones, UpTo ?? top, window), null)
                : (null, new("There is nothing to make a spectrum of between Start and the end of it."));
        }

        if (UpTo <= tones[0] * (1 + Rounding))
        {
            return (null, new($"A spectrum up to {Quantity.Text(UpTo.Value, "Hz")} does not show the signal, at {Quantity.Text(tones[0], "Hz")}."));
        }

        var cycle = driven.CycleWithin((end - earliest) * (1 + Rounding));
        var room = cycle is null ? 0 : (int)(((end - earliest) / cycle.Value) + Rounding);
        var periods = Periods ?? Math.Min(PeriodsByItself, Math.Max((int)(((end - settled) / (cycle ?? end)) + Rounding), Math.Min(LeastPeriods, room)));
        if (cycle is not { } period || periods > room || room < LeastPeriods)
        {
            var needed = Periods is { } asked ? $"{asked} periods do not fit in it" : $"A spectrum needs at least {LeastPeriods} periods";
            var together = tones.Count > 1 ? " in which all signals repeat together" : "";
            return (null, new(
                $"{needed}{together}: there {(room == 1 ? "is 1" : $"are {room}")} from {Quantity.Text(earliest, "s")} to {Quantity.Text(end, "s")}.",
                Stop: StopFor(driven, setup, time)));
        }

        return (
            new(earliest, end - (periods * period), end, periods, tones, UpTo ?? Math.Min(top, HighestHarmonic * tones[^1]), window),
            null);
    }

    /// <summary>The longest step with which a spectrum can go up to a frequency.</summary>
    public static double StepFor(double hertz) => RoundDown(1 / (TransientSetup.LeastStepsPerCycle * hertz));

    /// <summary>How long to measure to have enough periods after the circuit settled. Null when that would take too many steps.</summary>
    private double? StopFor(DrivenCircuit driven, TransientSetup setup, TransientTime time)
    {
        var fastest = driven.Frequencies[^1];
        var most = Math.Min(TransientSetup.MaxSteps, TransientSetup.MaxTotalSteps / (setup.ActiveTraces?.Count ?? 1));
        var longest = most * (setup.MaxStep ?? (1 / (fastest * TransientSetup.LeastStepsPerCycle)));
        if (driven.CycleWithin(longest) is not { } cycle)
        {
            return null;
        }

        var periods = Periods ?? PeriodsByItself;
        var stop = Math.Max(driven.Delay + (periods / (1 - SettlingPart) * cycle), time.Start + (periods * cycle));
        return stop <= longest ? double.Parse(stop.ToString("G12", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture) : null;
    }

    private static double RoundDown(double seconds)
    {
        var digit = Math.Pow(10, Math.Floor(Math.Log10(seconds)) - 2);
        return double.Parse((Math.Floor((seconds / digit) + 1e-6) * digit).ToString("G3", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);
    }
}

/// <summary>What a spectrum is of, with nothing left to choose.</summary>
/// <param name="Earliest">Where it can begin: what is before that is not shown, or is before the signals. In s.</param>
/// <param name="From">In s.</param>
/// <param name="To">In s.</param>
/// <param name="Periods">In which all signals repeat together. Null when no signal repeats, and then it does not fit the circuit.</param>
/// <param name="Tones">The frequencies of the signals, from low to high.</param>
/// <param name="UpTo">The highest frequency.</param>
public sealed record SpectrumStretch(
    double Earliest, double From, double To, int? Periods, IReadOnlyList<double> Tones, double UpTo, SpectrumWindow Window)
{
    /// <summary>From one frequency to the next, in Hz.</summary>
    public double Spacing => 1 / (To - From);
}

/// <summary>Why there is no spectrum.</summary>
/// <param name="Stop">A Stop with which there is one, in s.</param>
/// <param name="MaxStep">A Max step with which there is one, in s.</param>
public sealed record SpectrumProblem(string Message, double? Stop = null, double? MaxStep = null);
