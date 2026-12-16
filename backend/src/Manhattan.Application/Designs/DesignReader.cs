using Manhattan.Application.Components;
using Manhattan.Application.Drawings;
using Manhattan.Application.Projects;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Designs;

/// <summary>Any version of a design, in the forms in which it is looked at.</summary>
public sealed class DesignReader(IProjectRepository projects, IDrawingRenderer renderer)
{
    /// <param name="version">Left out: the current one.</param>
    public async Task<SchematicView> GetSchematicAsync(Guid id, int? version, CancellationToken cancellationToken)
    {
        var (project, loaded) = await LoadAsync(id, version, cancellationToken);
        return SchematicView.Of(DesignStatus.Of(project, loaded), loaded.Design);
    }

    /// <inheritdoc cref="GetSchematicAsync"/>
    public async Task<BoardView> GetBoardAsync(Guid id, int? version, CancellationToken cancellationToken)
    {
        var (project, loaded) = await LoadAsync(id, version, cancellationToken);
        return BoardView.Of(DesignStatus.Of(project, loaded), loaded.Design);
    }

    /// <summary>A picture of the schematic or the board, with its coordinates along the edges.</summary>
    /// <param name="region">What to show, in grid steps or in mm: [x, y, width, height]. Left out: everything.</param>
    /// <param name="version">Left out: the current one.</param>
    /// <returns>A PNG.</returns>
    public async Task<byte[]> GetScreenshotAsync(
        Guid id, DesignSide side, double[]? region, int? version, CancellationToken cancellationToken)
    {
        var design = (await LoadAsync(id, version, cancellationToken)).Version.Design;
        var (drawing, scale) = Screenshot.Compose(
            side == DesignSide.Schematic ? SchematicDrawing.Of(design) : BoardDrawing.Of(design),
            region is null ? null : Numbers.Rect(region));
        return renderer.RenderPng(drawing, scale);
    }

    public async Task<ProjectHistory> GetHistoryAsync(Guid id, CancellationToken cancellationToken)
    {
        var project = await projects.GetAsync(id, cancellationToken);
        return new(
            project.Id, project.Name.Value, project.CurrentVersion, await projects.ListVersionsAsync(id, cancellationToken));
    }

    /// <summary>The built-in components, and those of a project when one is given. The project's own come first.</summary>
    public async Task<IReadOnlyList<ComponentSummary>> ListComponentsAsync(Guid? id, CancellationToken cancellationToken)
    {
        var own = id is { } project ? (await LoadAsync(project, null, cancellationToken)).Version.Design.Library : Design.Empty.Library;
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
        var own = id is { } project ? (await LoadAsync(project, null, cancellationToken)).Version.Design.Library : Design.Empty.Library;
        return ComponentData.From(
            own.GetValueOrDefault(component) ?? BuiltInLibrary.Find(component)
            ?? throw new NotFoundException($"There is no component \"{component}\"."));
    }

    private async Task<(Project Project, ProjectVersion Version)> LoadAsync(
        Guid id, int? version, CancellationToken cancellationToken)
    {
        var project = await projects.GetAsync(id, cancellationToken);
        return (project, await projects.GetVersionAsync(project, version ?? project.CurrentVersion, cancellationToken));
    }
}

/// <param name="Version">The current version.</param>
/// <param name="Versions">All versions, the newest first. Those after an undo are still among them.</param>
public sealed record ProjectHistory(Guid ProjectId, string Project, int Version, IReadOnlyList<VersionSummary> Versions);
