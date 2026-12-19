using System.Globalization;
using Manhattan.Application.Limits;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A measurement over the time that can be done: nothing is missing, and it is known how long it takes.</summary>
public sealed record PreparedTransient
{
    internal int Version { get; }

    internal Design Design { get; }

    internal TransientSetup Setup { get; }

    internal TransientTime Time { get; }

    /// <summary>What the channels look at, each once.</summary>
    internal IReadOnlyList<AvailableReading> Readings { get; }

    internal string Inputs { get; }

    internal LimitChecker Limits { get; }

    /// <summary>The part of the result to give. Null for all of it.</summary>
    internal TransientWindow? Window { get; }

    /// <summary>What the spectrum is of. Null when nobody asks for one.</summary>
    internal SpectrumSetup? Spectrum { get; private init; }

    internal int Traces => Setup.ActiveTraces?.Count ?? 1;

    private PreparedTransient(
        int version, Design design, TransientSetup setup, TransientTime time, IReadOnlyList<AvailableReading> readings, string inputs, LimitChecker limits, TransientWindow? window) =>
        (Version, Design, Setup, Time, Readings, Inputs, Limits, Window) = (version, design, setup, time, readings, inputs, limits, window);

    /// <summary>The same with the spectrum of every curve in it.</summary>
    internal PreparedTransient WithSpectrum() => this with { Spectrum = Design.Bench.Spectrum ?? new() };

    /// <summary>Refused when it cannot be measured.</summary>
    internal static PreparedTransient Of(int version, Design design, TransientWindow? window = null)
    {
        var setup = TransientSuggestion.SetupOf(design);
        setup.Check(design);
        var time = setup.TimeOf(design) ?? throw new DomainException(WithoutTime(design, setup));

        // The values of a parameter do not change what is missing: where they could, they are refused before.
        var first = new Circuit(setup.Over(design).First());
        if (first.Gaps.Count > 0)
        {
            throw new DomainException($"Nothing was measured. {string.Join(' ', first.Gaps.Select(gap => gap.Message))}");
        }

        if (!first.Supplies.IsEmpty)
        {
            throw new DomainException("The supplies on the bench are only measured at rest for now, not over the time.");
        }

        var readings = TransientReadings.AvailableIn(first);
        var channels = TransientSuggestion.ChannelsOf(design, setup, readings);
        if (ProblemIn(channels, readings) is { } problem)
        {
            throw new DomainException(problem);
        }

        var limits = new LimitChecker(design);
        var inputs = InputsOf(first, setup, limits);
        return window is null || (window.Inputs == inputs && window.From < window.To)
            ? new(version, design, setup, time, [.. channels.Select(channel => channel.Reading).Distinct().Select(name => readings.First(reading => reading.Name == name))], inputs, limits, window)
            : throw new DomainException(window.Inputs == inputs
                ? "The part to look at has to end after it begins."
                : "The circuit or the settings changed since this was measured. Run the measurement again.");
    }

    /// <summary>The design of the trace that a moment is of. Refused when that is of another measurement.</summary>
    internal Design At(TransientPoint point) => point.Inputs == Inputs
        ? Setup.At(Design, point.Trace)
        : throw new DomainException("The circuit or the settings changed since this moment was measured. Run the measurement again.");

    /// <summary>The first step that is asked for: what is before it only leads to it.</summary>
    internal int FirstOf(TransientSolution solution)
    {
        var place = Array.BinarySearch(solution.Seconds, Time.Start * (1 - 1e-9));
        return Math.Min(place < 0 ? ~place : place, solution.Seconds.Length - 1);
    }

    /// <summary>The parts that get more than they can take in a trace.</summary>
    internal HashSet<string> ExceededIn(DrivenCircuit driven, TransientSolution solution) =>
        [.. Limits.Check(driven, solution, FirstOf(solution)).Where(check => check.Verdict.Outcome == LimitOutcome.Exceeded).Select(check => check.Part)];

    internal static string InputsOf(Circuit first, TransientSetup setup, LimitChecker limits) => CircuitInputs.CodeOf(
        first,
        [
            .. setup.Signals.Where(signal => signal.Waveform is not null).Select(signal => string.Create(CultureInfo.InvariantCulture, $"{signal}")),
            string.Create(CultureInfo.InvariantCulture, $"{setup.Start:R} {setup.Stop:R} {setup.MaxStep:R} {setup.From} {setup.Method} {setup.IsVerified}"),
            $"{setup.ActiveTraces}",
            .. limits.Inputs,
        ]);

    internal TransientRequest ToRequest() => new(Time.Stop, Time.MaxStep, Setup.Method, Tolerances.OverTime);

    /// <summary>What to do first, as long as nothing says how long to measure.</summary>
    internal static string WithoutTime(Design design, TransientSetup setup)
    {
        if (setup.Signals.Any(signal => signal.Waveform is not null))
        {
            return TransientSetup.WithoutStop;
        }

        var choices = Excitation.ChoicesIn(design).Select(choice => choice.Subject).ToList();
        return choices.Count > 0
            ? $"Choose a signal first, for {(choices.Count == 1 ? choices[0] : $"one or more of {string.Join(", ", choices)}")}."
            : "Put a source on the input first, such as 0 V.";
    }

    /// <summary>Why these cannot be looked at. Null when they can.</summary>
    internal static string? ProblemIn(IReadOnlyList<Channel> channels, IReadOnlyList<AvailableReading> readings)
    {
        if (AvailableReading.NameProblemIn(readings) is { } twice)
        {
            return twice;
        }

        var names = readings.Select(reading => reading.Name).ToHashSet();
        return channels.FirstOrDefault(channel => !names.Contains(channel.Reading)) is { } unknown
            ? $"There is no reading \"{unknown.Reading}\". There are {string.Join(", ", names)}."
            : null;
    }
}
