using Manhattan.Application.Components;
using Manhattan.Application.Drawings;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Designs;

/// <summary>Any version of a design, in the forms in which it is looked at.</summary>
public sealed class DesignReader(IProjectRepository projects, OperatingPoint operatingPoint, IDrawingRenderer renderer)
{
    /// <param name="version">Left out: the current one.</param>
    public async Task<SchematicView> GetSchematicAsync(Guid id, int? version, CancellationToken cancellationToken)
    {
        var (project, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        return SchematicView.Of(DesignStatus.Of(project, loaded), loaded.Design);
    }

    /// <inheritdoc cref="GetSchematicAsync"/>
    public async Task<BoardView> GetBoardAsync(Guid id, int? version, CancellationToken cancellationToken)
    {
        var (project, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        return BoardView.Of(DesignStatus.Of(project, loaded), loaded.Design);
    }

    /// <summary>What the design is measured with, and what is still missing for that.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<BenchView> GetBenchAsync(Guid id, int? version, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        return BenchView.Of(loaded.Number, loaded.Design);
    }

    /// <summary>The schematic or the board as what there is to draw: what a screenshot is made of, without coordinates along the edges.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<DrawingView> GetDrawingAsync(Guid id, DesignSide side, int? version, CancellationToken cancellationToken) =>
        DrawingView.Of(await DrawAsync((await projects.LoadAsync(id, version, cancellationToken)).Version.Design, side, cancellationToken));

    /// <summary>A picture of the schematic or the board, with its coordinates along the edges.</summary>
    /// <param name="region">What to show, in grid steps or in mm: [x, y, width, height]. Left out: everything.</param>
    /// <param name="version">Left out: the current one.</param>
    /// <returns>A PNG.</returns>
    public async Task<byte[]> GetScreenshotAsync(
        Guid id, DesignSide side, double[]? region, int? version, CancellationToken cancellationToken)
    {
        var design = (await projects.LoadAsync(id, version, cancellationToken)).Version.Design;
        var (drawing, scale) = Screenshot.Compose(
            await DrawAsync(design, side, cancellationToken), region is null ? null : Numbers.Rect(region));
        return renderer.RenderPng(drawing, scale);
    }

    public async Task<ProjectHistory> GetHistoryAsync(Guid id, CancellationToken cancellationToken)
    {
        var project = await projects.GetAsync(id, cancellationToken);
        var versions = await projects.ListVersionsAsync(id, cancellationToken);
        return new(
            project.Id,
            project.Name.Value,
            project.CurrentVersion,
            versions.Single(version => version.Number == project.CurrentVersion).Parent,
            Project.RedoTarget(versions.Where(version => version.Parent == project.CurrentVersion).Select(version => version.Number)),
            versions);
    }

    /// <summary>The built-in components, and those of a project when one is given. The project's own come first.</summary>
    public async Task<IReadOnlyList<ComponentSummary>> ListComponentsAsync(Guid? id, CancellationToken cancellationToken)
    {
        var own = id is { } project ? (await projects.LoadAsync(project, null, cancellationToken)).Version.Design.Library : Design.Empty.Library;
        return
        [
            .. own.Values.Select(definition => ComponentSummary.Of(definition, inProject: true)),
            .. BuiltInLibrary.Definitions.Where(definition => !own.ContainsKey(definition.Id))
                .Select(definition => ComponentSummary.Of(definition, inProject: false)),
        ];
    }

    /// <inheritdoc cref="ListComponentsAsync"/>
    public async Task<ComponentData> GetComponentAsync(Guid? id, string component, CancellationToken cancellationToken)
    {
        var own = id is { } project ? (await projects.LoadAsync(project, null, cancellationToken)).Version.Design.Library : Design.Empty.Library;
        return ComponentData.From(
            own.GetValueOrDefault(component) ?? BuiltInLibrary.Find(component)
            ?? throw new NotFoundException($"There is no component \"{component}\"."));
    }

    private async Task<Drawing> DrawAsync(Design design, DesignSide side, CancellationToken cancellationToken) => side switch
    {
        DesignSide.Schematic => SchematicDrawing.Of(design),
        DesignSide.Board => BoardDrawing.Of(design),
        _ => await operatingPoint.DrawAsync(design, cancellationToken),
    };
}

/// <param name="Version">The current version.</param>
/// <param name="UndoTo">The version an undo goes to; null when there is nothing to undo.</param>
/// <param name="RedoTo">The version a redo goes to; null when there is nothing to redo.</param>
/// <param name="Versions">All versions, the newest first. Those after an undo are still among them.</param>
public sealed record ProjectHistory(
    Guid ProjectId, string Project, int Version, int? UndoTo, int? RedoTo, IReadOnlyList<VersionSummary> Versions);
