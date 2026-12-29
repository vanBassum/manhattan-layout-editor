using System.ComponentModel;
using Manhattan.Application.Components;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Designs;

/// <summary>Any version of a design, in the forms in which it is looked at.</summary>
public sealed class DesignReader(
    IProjectRepository projects, OperatingPoint operatingPoint, AcAnalysis ac, TransientAnalysis transient, IDrawingRenderer renderer)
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

    /// <summary>What the parts can take, and for which that is not known.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<LimitsView> GetLimitsAsync(Guid id, int? version, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        return LimitsView.Of(loaded.Number, loaded.Design);
    }

    /// <summary>A picture of the schematic or the board, with its coordinates along the edges.</summary>
    /// <param name="region">What to show, in grid steps or in mm: [x, y, width, height]. Left out: everything.</param>
    /// <param name="version">Left out: the current one.</param>
    /// <returns>A PNG.</returns>
    /// <param name="temporary">What is different for this picture only. It makes no version.</param>
    /// <param name="at">For the simulation: a point of another measurement than the operating point. Null for that.</param>
    public async Task<byte[]> GetScreenshotAsync(
        Guid id, DesignSide side, double[]? region, int? version, IReadOnlyList<CircuitEdit> temporary, SimulationMoment? at,
        CancellationToken cancellationToken, Theme theme = Theme.Light)
    {
        var loaded = (await projects.LoadAsync(id, version, cancellationToken)).Version;
        var design = temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design;
        var drawing = at is null ? await DrawAsync(design, side, cancellationToken)
            : side == DesignSide.Simulation ? await DrawAsync(loaded.Number, design, at, cancellationToken)
            : throw new DomainException("A point of a measurement can only be shown in the view simulation.");
        var (picture, scale) = Screenshot.Compose(drawing, region is null ? null : Numbers.Rect(region));
        return renderer.RenderPng(picture, scale, theme);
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

    private async Task<Drawing> DrawAsync(int version, Design design, SimulationMoment at, CancellationToken cancellationToken) => at switch
    {
        { X: { } x, Hertz: null, Seconds: null } => await operatingPoint.DrawAsync(
            PreparedSweep.Of(version, design, at.Sweep).Sweep.At(design, x, at.Trace), cancellationToken),
        { X: null, Hertz: { } hertz, Seconds: null } => await ac.DrawAsync(version, design, hertz, at.Trace, cancellationToken),
        { X: null, Hertz: null, Seconds: { } seconds } => await transient.DrawAsync(version, design, seconds, at.Trace, cancellationToken),
        _ => throw new DomainException("Give one of x, hertz and seconds: a point of the sweep, of the frequency response, or of the time."),
    };

    private async Task<Drawing> DrawAsync(Design design, DesignSide side, CancellationToken cancellationToken) => side switch
    {
        DesignSide.Schematic => SchematicDrawing.Of(design),
        DesignSide.Board => BoardDrawing.Of(design),
        _ => await operatingPoint.DrawAsync(design, cancellationToken),
    };
}

/// <summary>Which point of a measurement to show in the schematic, in place of the operating point.</summary>
public sealed record SimulationMoment
{
    [Description("A point of measure_sweep: the value of its x parameter.")]
    public decimal? X { get; init; }

    [Description("With x: the sweep that was given to measure_sweep. Null: the sweeper on the bench.")]
    public SweepData? Sweep { get; init; }

    [Description("A frequency of measure_frequency_response, in Hz. The nearest one that it measures is shown: amplitudes, without arrows.")]
    public double? Hertz { get; init; }

    [Description("A moment of measure_transient, in s. The nearest step is shown.")]
    public double? Seconds { get; init; }

    [Description("The value of the parameter of the traces, when the measurement has them. Left out: the measurement without its traces.")]
    public decimal? Trace { get; init; }
}

/// <param name="Version">The current version.</param>
/// <param name="UndoTo">The version an undo goes to; null when there is nothing to undo.</param>
/// <param name="RedoTo">The version a redo goes to; null when there is nothing to redo.</param>
/// <param name="Versions">All versions, the newest first. Those after an undo are still among them.</param>
public sealed record ProjectHistory(
    Guid ProjectId, string Project, int Version, int? UndoTo, int? RedoTo, IReadOnlyList<VersionSummary> Versions);
