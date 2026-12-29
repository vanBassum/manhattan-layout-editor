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

/// <summary>Measures how a circuit answers small signals around its operating point, over a range of frequencies.</summary>
public sealed class AcAnalysis(IProjectRepository projects, ICircuitSimulator simulator, TimeProvider clock)
{
    /// <summary>How many are solved in one go. More is not faster, and says less often how far it is.</summary>
    private const int GroupSize = 4000;

    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(60);

    /// <param name="version">Left out: the current one.</param>
    /// <param name="changes">What is not saved yet, how it is measured too.</param>
    public async Task<AcSetupView> GetSetupAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var design = draft.Design;
        var setup = AcSuggestion.SetupOf(design);
        var (problem, start, frequencies) = ((string?)null, design, (int?)null);
        try
        {
            frequencies = setup.Frequencies.Count;
            setup.Check(design);
            start = setup.Over(design).First();
        }
        catch (DomainException refusal)
        {
            problem = refusal.Message;
        }

        var circuit = new Circuit(start);
        var readings = AcReadings.AvailableIn(circuit);
        var channels = AcSuggestion.ChannelsOf(design, setup, readings);
        return new(
            BenchView.Of(draft.Version.Number, design),
            LimitsView.Of(draft.Version.Number, design),
            AcData.Of(setup),
            problem ?? (setup.Excitation is null ? PreparedAc.WithoutExcitation(design) : PreparedAc.ProblemIn(channels, readings)),
            circuit.Gaps,
            PreparedAc.InputsOf(circuit, setup),
            frequencies,
            problem is null && setup.ActiveTraces is { } traces ? SweepAxisValues.Of(traces, design) : null,
            SweepOption.OfSmallSignals(design),
            [.. Excitation.ChoicesIn(design).Select(choice => new ExcitationOption(choice.Kind, choice.Subject))],
            readings,
            [.. channels.Select(AcChannelData.Of)]);
    }

    /// <inheritdoc cref="GetSetupAsync"/>
    /// <returns>The measurement, ready to be done. Refused when that is not possible.</returns>
    public async Task<PreparedAc> PrepareAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return PreparedAc.Of(draft.Version.Number, draft.Design);
    }

    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    /// <param name="cutoff">Null to look for no −3 dB points.</param>
    /// <param name="from">The lowest frequency to give, in Hz. Null: from the start.</param>
    /// <param name="to">The highest frequency to give, in Hz. Null: to the end.</param>
    /// <returns>Only the quantities that a channel looks at, at about <see cref="PointsToRead"/> frequencies at most.</returns>
    public async Task<AcResult> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, CutoffReference? cutoff, double? from, double? to,
        CancellationToken cancellationToken, int mostPoints = PointsToRead)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        var prepared = PreparedAc.Of(loaded.Number, temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design);
        var result = (await MeasureAsync(prepared, cutoff, cancellationToken).LastAsync(cancellationToken)).Result!;
        return AcTable.Within(AcTable.OnlyAsked(result, prepared.Channels), from, to, mostPoints);
    }

    /// <summary>For a model to read: as many as a transient gives.</summary>
    private const int PointsToRead = 200;

    /// <summary>
    /// Everything in the circuit at one frequency of a result, and the schematic with that in it. All of the trace is measured
    /// again, so that it is exactly the same point and gets the same checks.
    /// </summary>
    /// <inheritdoc cref="GetSetupAsync"/>
    public async Task<DrawnAcPoint> MeasureAndDrawAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, AcPoint at, CancellationToken cancellationToken)
    {
        var prepared = await PrepareAsync(id, version, changes, cancellationToken);
        return await MeasureAndDrawAsync(prepared, at, cancellationToken);
    }

    /// <summary>The schematic at the measured frequency nearest to <paramref name="hertz"/>, for a screenshot.</summary>
    /// <param name="trace">The value of the parameter of the traces. Null when there are none.</param>
    internal async Task<Drawing> DrawAsync(int version, Design design, double hertz, decimal? trace, CancellationToken cancellationToken)
    {
        var prepared = PreparedAc.Of(version, design);
        var nearest = prepared.Setup.Frequencies.Values.MinBy(frequency => Math.Abs(Math.Log(frequency / hertz)));
        return (await MeasureAndDrawAsync(prepared, new(nearest, trace, prepared.Inputs), cancellationToken)).Picture!;
    }

    private async Task<DrawnAcPoint> MeasureAndDrawAsync(PreparedAc prepared, AcPoint at, CancellationToken cancellationToken)
    {
        var (design, frequency) = prepared.At(at);
        var (circuit, excitation, frequencies) = (new Circuit(design), prepared.Excitation, prepared.Setup.Frequencies);
        var answer = (await simulator.SolveAcAsync([circuit], excitation, frequencies, Tolerances.AtRest, cancellationToken))[0];
        var measured = AcMeasurement.Of(circuit, excitation, frequencies, answer);
        return measured.Solution is null
            ? throw new DomainException(measured.Problem ?? "Not measured.")
            : DrawnAcPoint.Of(prepared.Version, at, frequency, design, circuit, excitation, measured);
    }

    /// <param name="cutoff">Null to look for no −3 dB points.</param>
    /// <returns>How far it is after every group of traces, and the result with the last one.</returns>
    public async IAsyncEnumerable<AcProgress> MeasureAsync(
        PreparedAc prepared, CutoffReference? cutoff, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var budget = new TimeBudget(clock, TimeLimit);
        var (excitation, frequencies) = (prepared.Excitation, prepared.Setup.Frequencies);
        var total = (prepared.Setup.ActiveTraces?.Count ?? 1) * frequencies.Count;
        var table = new AcTable(prepared, cutoff);
        foreach (var group in prepared.Setup.Over(prepared.Design).Chunk(Math.Max(1, GroupSize / frequencies.Count)))
        {
            yield return new(table.Count * frequencies.Count, total, null);
            Circuit[] circuits = [.. group.Select(design => new Circuit(design))];
            var answers = await budget.DoWithinAsync(
                left => simulator.SolveAcAsync(circuits, excitation, frequencies, Tolerances.AtRest, left), cancellationToken);
            if (answers is null)
            {
                table.SkipRest($"Not measured: all of it took longer than {TimeLimit.TotalSeconds} seconds.");
                break;
            }

            foreach (var (circuit, answer) in circuits.Zip(answers))
            {
                table.Add(circuit, AcMeasurement.Of(circuit, excitation, frequencies, answer));
            }
        }

        yield return new(total, total, table.ToResult());
    }
}
