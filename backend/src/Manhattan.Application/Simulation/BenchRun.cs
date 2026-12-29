using System.ComponentModel;
using System.Runtime.CompilerServices;
using Manhattan.Application.Drafts;
using Manhattan.Application.Projects;

namespace Manhattan.Application.Simulation;

/// <summary>Measures the bench while its sweeper goes through its range, for who looks at the instruments.</summary>
public sealed class BenchRun(IProjectRepository projects, SweepRunner sweep)
{
    /// <param name="version">Left out: the current one.</param>
    /// <param name="changes">What is not saved yet.</param>
    /// <returns>The steps of the run, measured while they are asked for. Refused when that is not possible.</returns>
    public async Task<IAsyncEnumerable<RunProgress>> StartAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return RunAsync(sweep.Prepare(draft.Version.Number, draft.Design, sweep: null), draft.Design.Bench.Readings, cancellationToken);
    }

    private async IAsyncEnumerable<RunProgress> RunAsync(
        PreparedSweep prepared, IReadOnlyDictionary<string, string> readings, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        yield return new(0, prepared.Sweep.Count, []);
        await foreach (var progress in sweep.MeasureAsync(prepared, cancellationToken))
        {
            if (progress.Result is null)
            {
                yield return new(progress.Done, progress.Total, [.. progress.Points.Select(point => RunPoint.Of(point, readings))]);
            }
        }
    }
}

/// <param name="Points">What was measured since the one before.</param>
public sealed record RunProgress(int Done, int Total, IReadOnlyList<RunPoint> Points);

public sealed record RunPoint(
    [property: Description("What the instruments read, such as \"V1.Current\". Null when there is no answer that can be trusted.")]
    IReadOnlyDictionary<string, double>? Readings,
    [property: Description("Why there is none.")] string? Problem)
{
    internal static RunPoint Of(PointResult point, IReadOnlyDictionary<string, string> readings) => new(
        point.Values?.Where(value => value.Value is not null && readings.ContainsKey(value.Key)).ToDictionary(value => value.Key, value => value.Value!.Value),
        point.Problem);
}
