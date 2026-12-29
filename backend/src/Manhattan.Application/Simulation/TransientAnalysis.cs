using System.Runtime.CompilerServices;
using Manhattan.Application.Drafts;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Measures what a circuit does over the time, with signals on its sources.</summary>
public sealed class TransientAnalysis(IProjectRepository projects, ICircuitSimulator simulator, TimeProvider clock)
{
    /// <summary>How many steps are done in one go. More is not faster, takes more memory, and says less often how far it is.</summary>
    private const int GroupSteps = 50_000;

    /// <summary>Of one trace to give to the viewer, which can ask for every step of a part.</summary>
    private const int MostPoints = 20_000;

    /// <summary>Of all traces and channels together.</summary>
    private const int MostValues = 200_000;

    /// <summary>With fewer a graph of many traces is too coarse, however many values it takes.</summary>
    private const int LeastPoints = 2_000;

    /// <summary>For who reads all numbers.</summary>
    private const int PointsToRead = 200;

    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(60);

    /// <param name="version">Left out: the current one.</param>
    /// <param name="changes">What is not saved yet, how it is measured too.</param>
    public async Task<TransientSetupView> GetSetupAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var design = draft.Design;
        var setup = TransientSuggestion.SetupOf(design);
        var (problem, start, time) = ((string?)null, design, (TransientTime?)null);
        try
        {
            setup.Check(design);
            start = setup.Over(design).First();
            time = setup.TimeOf(design);
        }
        catch (DomainException refusal)
        {
            problem = refusal.Message;
        }

        var circuit = new Circuit(start);
        var readings = TransientReadings.AvailableIn(circuit);
        var channels = TransientSuggestion.ChannelsOf(design, setup, readings);
        var sources = TransientSuggestion.OptionsOf(design, setup);
        return new(
            BenchView.Of(draft.Version.Number, design),
            LimitsView.Of(draft.Version.Number, design),
            TransientData.Of(setup),
            problem ?? (time is null ? PreparedTransient.WithoutTime(design, setup) : PreparedTransient.ProblemIn(channels, readings)),
            circuit.Gaps,
            PreparedTransient.InputsOf(circuit, setup, new(design)),
            time,
            problem is null && setup.ActiveTraces is { } traces ? SweepAxisValues.Of(traces, design) : null,
            SweepOption.OverTime(design),
            sources,
            [
                .. setup.Signals.Select(signal => SignalPreview.Of(
                    signal,
                    sources.FirstOrDefault(source => (source.Kind, source.Subject) == (signal.Kind, signal.Subject))?.Rest ?? 0,
                    setup.From,
                    time?.Stop)),
            ],
            readings,
            [.. channels.Select(ChannelData.Of)],
            SpectrumSetupView.Of(design, setup, problem is null ? time : null));
    }

    /// <inheritdoc cref="GetSetupAsync"/>
    /// <param name="window">A part of the result to see every step of. Null for all of it.</param>
    /// <param name="hasSpectrum">Whether the spectrum of every curve is asked for as well.</param>
    /// <returns>The measurement, ready to be done. Refused when that is not possible.</returns>
    public async Task<PreparedTransient> PrepareAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, TransientWindow? window, bool hasSpectrum, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var prepared = PreparedTransient.Of(draft.Version.Number, draft.Design, window);
        return hasSpectrum ? prepared.WithSpectrum() : prepared;
    }

    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    /// <param name="from">From when to give points, in s. Null for the start of the measurement.</param>
    /// <param name="to">Until when. Null for the end.</param>
    /// <returns>With a few points for each trace, for who reads all of them.</returns>
    public async Task<TransientResult> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, double? from, double? to, CancellationToken cancellationToken,
        int mostPoints = PointsToRead)
    {
        var (number, design) = await LoadAsync(id, version, temporary, cancellationToken);
        var prepared = PreparedTransient.Of(number, design);
        if (from is not null || to is not null)
        {
            prepared = PreparedTransient.Of(number, design, new(from ?? prepared.Time.Start, to ?? prepared.Time.Stop, prepared.Inputs));
        }

        var result = (await MeasureAsync(prepared, mostPoints, cancellationToken).LastAsync(cancellationToken)).Result!;
        return result with { Limits = result.Limits?.ToRead() };
    }

    /// <inheritdoc cref="MeasureAsync(Guid, int?, IReadOnlyList{CircuitEdit}, double?, double?, CancellationToken, int)"/>
    /// <param name="hasValues">Whether every frequency is given, and not only the harmonics and the highest peaks.</param>
    /// <returns>The spectrum of every channel.</returns>
    public async Task<SpectrumReport> MeasureSpectrumAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, bool hasValues, CancellationToken cancellationToken)
    {
        var (number, design) = await LoadAsync(id, version, temporary, cancellationToken);
        var prepared = PreparedTransient.Of(number, design).WithSpectrum();
        var result = (await MeasureAsync(prepared, PointsToRead, cancellationToken).LastAsync(cancellationToken)).Result!;
        return SpectrumReport.Of(result, hasValues);
    }

    /// <summary>
    /// Everything in the circuit at one moment of a result and at others around it, and the schematic to see that in. All of
    /// the trace is measured again, as what happens now depends on everything before. So it is exactly the same moment.
    /// </summary>
    /// <inheritdoc cref="GetSetupAsync"/>
    public async Task<TransientFilm> FilmAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, TransientPoint at, CancellationToken cancellationToken)
    {
        var prepared = await PrepareAsync(id, version, changes, null, false, cancellationToken);
        var (design, measured) = await MeasureTraceAsync(prepared, prepared.At(at), cancellationToken);
        return TransientFilm.Of(prepared.Version, at, prepared.Time, design, measured, prepared.Readings, prepared.ExceededIn(measured.Driven, measured.Solution!));
    }

    /// <summary>The schematic at the step nearest to <paramref name="seconds"/>, for a screenshot.</summary>
    /// <param name="trace">The value of the parameter of the traces. Null when there are none.</param>
    internal async Task<Drawing> DrawAsync(int version, Design design, double seconds, decimal? trace, CancellationToken cancellationToken)
    {
        var prepared = PreparedTransient.Of(version, design);
        var (traced, measured) = await MeasureTraceAsync(prepared, prepared.Setup.At(design, trace), cancellationToken);
        var solution = measured.Solution!;
        var nearest = solution.Seconds[TransientFilm.PlaceOf(solution.Seconds, Math.Clamp(seconds, prepared.Time.Start, prepared.Time.Stop))];
        var at = new TransientPoint(nearest, trace, prepared.Time.Start, prepared.Time.Stop, prepared.Inputs);
        return TransientFilm.Of(prepared.Version, at, prepared.Time, traced, measured, prepared.Readings, prepared.ExceededIn(measured.Driven, solution)).Moment!;
    }

    /// <summary>One trace, with all of its steps.</summary>
    private async Task<(Design Design, TransientMeasurement Measured)> MeasureTraceAsync(
        PreparedTransient prepared, Design design, CancellationToken cancellationToken)
    {
        var (driven, request) = (DrivenCircuit.Of(design), prepared.ToRequest());
        var answers = await new TimeBudget(clock, TimeLimit).DoWithinAsync(left => simulator.SolveTransientAsync([driven], request, left), cancellationToken);
        var measured = answers is null
            ? throw new DomainException($"Not measured: it took longer than {TimeLimit.TotalSeconds} seconds.")
            : TransientMeasurement.Of(driven, request, answers[0]);
        return measured.Solution is null ? throw new DomainException(measured.Problem ?? "Not measured.") : (design, measured);
    }

    private async Task<(int Number, Design Design)> LoadAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        return (loaded.Number, temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design);
    }

    /// <returns>How far it is after every group of traces, and the result with the last one.</returns>
    public IAsyncEnumerable<TransientProgress> MeasureAsync(PreparedTransient prepared, CancellationToken cancellationToken) => MeasureAsync(
        prepared,
        prepared.Window is { IsComplete: true }
            ? int.MaxValue
            : Math.Clamp(MostValues / prepared.Traces / Math.Max(1, prepared.Readings.Count), LeastPoints, MostPoints),
        cancellationToken);

    private async IAsyncEnumerable<TransientProgress> MeasureAsync(
        PreparedTransient prepared, int mostPoints, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var budget = new TimeBudget(clock, TimeLimit);
        var (request, steps) = (prepared.ToRequest(), prepared.Time.Steps);

        // Of a part all of it was checked before.
        var isVerified = prepared.Setup.IsVerified && prepared.Window is null;
        var table = new TransientTable(prepared, mostPoints);
        foreach (var group in prepared.Setup.Over(prepared.Design).Chunk(Math.Max(1, GroupSteps / steps)))
        {
            yield return new(table.Count * steps, prepared.Traces * steps, null);
            DrivenCircuit[] circuits = [.. group.Select(DrivenCircuit.Of)];
            var answering = SolveAsync(circuits, request);

            // It does not depend on the answer, so there is no need to wait for that.
            var verifying = isVerified
                ? SolveAsync(circuits, TransientAccuracy.Stricter(request, PartsIn(circuits[0].Circuit)))
                : Task.FromResult<IReadOnlyList<TransientAnswer>?>(null);
            await Task.WhenAll(answering, verifying);
            if (await answering is not { } answers)
            {
                table.SkipRest($"Not measured: all of it took longer than {TimeLimit.TotalSeconds} seconds. A larger Max step or an earlier Stop helps.");
                break;
            }

            var verifications = await verifying;
            foreach (var (k, answer) in answers.Index())
            {
                var verification = !isVerified ? null : verifications?[k] ?? new(null, "Calculating it once more took too long.");
                table.Add(TransientMeasurement.Of(circuits[k], request, answer), verification);
            }
        }

        yield return new(prepared.Traces * steps, prepared.Traces * steps, table.ToResult());

        Task<IReadOnlyList<TransientAnswer>?> SolveAsync(DrivenCircuit[] circuits, TransientRequest asked) =>
            budget.DoWithinAsync(left => simulator.SolveTransientAsync(circuits, asked, left), cancellationToken);

        HashSet<string> PartsIn(Circuit circuit) => [.. prepared.Readings.SelectMany(reading => TransientReadings.PartsOf(reading, circuit))];
    }
}
