using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;

namespace Manhattan.Application.Drafts;

/// <summary>A design as it would be with changes that are not saved yet.</summary>
public sealed class DraftReader(IProjectRepository projects)
{
    /// <param name="version">Left out: the current one.</param>
    public async Task<IReadOnlyList<ReviewedChange>> ReviewAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken) =>
        (await Draft.LoadAsync(projects, id, version, changes, cancellationToken)).Review;

    /// <inheritdoc cref="ReviewAsync"/>
    public async Task<DrawnSchematic> GetSchematicAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return new(
            SchematicView.Of(DesignStatus.Of(draft.Project, draft.Version, draft.Design), draft.Design),
            DrawingView.Of(SchematicDrawing.Of(draft.Design)));
    }

    /// <inheritdoc cref="ReviewAsync"/>
    public async Task<DrawnBoard> GetBoardAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return new(
            BoardView.Of(DesignStatus.Of(draft.Project, draft.Version, draft.Design), draft.Design),
            DrawingView.Of(BoardDrawing.Of(draft.Design)));
    }

    /// <summary>What the design is measured with, without measuring it.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<BenchView> GetBenchAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return BenchView.Of(draft.Version.Number, draft.Design);
    }
}

public sealed record DrawnSchematic(SchematicView Schematic, DrawingView Drawing);

public sealed record DrawnBoard(BoardView Board, DrawingView Drawing);
