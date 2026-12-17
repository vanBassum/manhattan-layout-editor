using System.Runtime.CompilerServices;
using Manhattan.Application.Drafts;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Does an analysis again and again, while one or two parameters change. What that analysis is, is not known here.</summary>
public sealed class SweepRunner(IProjectRepository projects, IPointAnalysis analysis, TimeProvider clock)
{
    /// <summary>How many are solved in one go. More is not faster, and says less often how far it is.</summary>
    private const int GroupSize = 200;

    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(60);

    /// <param name="version">Left out: the current one.</param>
    /// <param name="changes">What is not saved yet, the sweep itself too.</param>
    public async Task<SweepSetup> GetSetupAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var design = draft.Design;
        var sweep = SweepOption.SweepOf(design);
        var readings = analysis.ReadingsOf(new(design));
        var (problem, start) = (NameProblemIn(readings), design);
        try
        {
            sweep.Check(design);
            start = sweep.Over(design).First();
        }
        catch (DomainException refusal)
        {
            problem = refusal.Message;
        }

        var circuit = new Circuit(start);
        return new(
            BenchView.Of(draft.Version.Number, design),
            LimitsView.Of(draft.Version.Number, design),
            SweepData.Of(sweep),
            problem,
            circuit.Gaps,
            PreparedSweep.InputsOf(circuit, sweep, new(design)),
            problem is null ? SweepAxisValues.Of(sweep.X) : null,
            problem is null && sweep.Traces is { } traces ? SweepAxisValues.Of(traces) : null,
            SweepOption.Of(design),
            readings,
            [.. (design.Bench.Channels ?? AvailableReading.Suggest(design, readings)).Select(ChannelData.Of)]);
    }

    /// <inheritdoc cref="GetSetupAsync"/>
    /// <returns>The sweep, ready to be measured. Refused when that is not possible.</returns>
    public async Task<PreparedSweep> PrepareAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return Prepare(draft.Version.Number, draft.Design);
    }

    private PreparedSweep Prepare(int version, Design design)
    {
        var prepared = PreparedSweep.Of(version, design);
        return NameProblemIn(analysis.ReadingsOf(prepared.First)) is { } problem ? throw new DomainException(problem) : prepared;
    }

    /// <summary>Every reading is a column by its name. A net and a part with the same name can both have a current.</summary>
    private static string? NameProblemIn(IReadOnlyList<AvailableReading> readings) =>
        readings.CountBy(reading => reading.Name).FirstOrDefault(name => name.Value > 1).Key is { } twice
            ? $"There are two readings called \"{twice}\". Give the part or the net another name."
            : null;

    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    /// <param name="readings">The columns to give. Left out: the channels of the design.</param>
    public async Task<SweepResult> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, IReadOnlyList<string>? readings, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        var prepared = Prepare(loaded.Number, temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design);
        var available = analysis.ReadingsOf(prepared.First);
        var names = readings ?? [.. (prepared.Design.Bench.Channels ?? AvailableReading.Suggest(prepared.Design, available)).Select(channel => channel.Reading)];
        var known = available.Select(reading => reading.Name).ToHashSet();
        if (names.FirstOrDefault(name => !known.Contains(name)) is { } unknown)
        {
            throw new DomainException($"There is no reading \"{unknown}\". There are {string.Join(", ", known)}.");
        }

        var result = (await MeasureAsync(prepared, cancellationToken).LastAsync(cancellationToken)).Result!;
        return result with { Columns = [.. result.Columns.Where(column => names.Contains(column.Name))] };
    }

    /// <returns>How far it is after every group, and the result with the last one.</returns>
    public async IAsyncEnumerable<SweepProgress> MeasureAsync(
        PreparedSweep prepared, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var start = clock.GetTimestamp();
        var total = prepared.Sweep.Count;
        var table = new SweepTable(prepared, analysis.ReadingsOf(prepared.First), total);
        foreach (var group in prepared.Sweep.Over(prepared.Design).Chunk(GroupSize))
        {
            yield return new(table.Count, total, null);
            Circuit[] circuits = [.. group.Select(design => new Circuit(design))];
            if (await MeasureWithinAsync(TimeLimit - clock.GetElapsedTime(start), circuits, cancellationToken) is not { } points)
            {
                table.Skip(total - table.Count, $"Not measured: the sweep took longer than {TimeLimit.TotalSeconds} seconds.");
                break;
            }

            foreach (var (circuit, point) in circuits.Zip(points))
            {
                table.Add(circuit, point);
            }
        }

        yield return new(total, total, table.ToResult());
    }

    /// <returns>Null when there is not enough time for all of them.</returns>
    private async Task<IReadOnlyList<PointResult>?> MeasureWithinAsync(
        TimeSpan time, IReadOnlyList<Circuit> circuits, CancellationToken cancellationToken)
    {
        if (time <= TimeSpan.Zero)
        {
            return null;
        }

        using var limit = new CancellationTokenSource(time, clock);
        using var either = CancellationTokenSource.CreateLinkedTokenSource(limit.Token, cancellationToken);
        try
        {
            return await analysis.MeasureAsync(circuits, either.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return null;
        }
    }
}
