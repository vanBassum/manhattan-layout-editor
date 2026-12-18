using System.ComponentModel;
using Manhattan.Application.Components;
using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Manhattan.Api.Mcp;

/// <summary>Reading a design, changing it, and going back to how it was.</summary>
[McpServerToolType]
internal sealed class DesignTools(ProjectCatalog catalog, DesignReader designs, ProjectEditor editor)
{
    private const string Project = ProjectTools.ProjectParameter;
    private const string OldVersion = "The version to look at. Left out: the current one.";
    private const string BasedOn = "The version you read and base this on. It is refused when that is no longer the current one.";

    [McpServerTool(Name = "get_schematic", ReadOnly = true, OpenWorld = false)]
    [Description("The schematic as data, in grid steps of 0.1 inch with y down: every part with the place of its pins and the net each is on, "
        + "the wires and the net labels. A pin or wire without a net is connected to nothing. A net without a label is called after "
        + "its first pin, such as \"R4.2\". Also gives the current version and the problems of the schematic and the board.")]
    public async Task<SchematicView> GetSchematic(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null) =>
        await designs.GetSchematicAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "get_board", ReadOnly = true, OpenWorld = false)]
    [Description("The board as data, in mm with y down: every part with its body and where each lead goes, and every island of copper with "
        + "the pins that belong on it. The cut between two islands runs along their shared edge and takes half the isolation width off "
        + "each, so a lead has to end at least that far inside its island. Also gives the current version and the problems.")]
    public async Task<BoardView> GetBoard(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null) =>
        await designs.GetBoardAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "screenshot", ReadOnly = true, OpenWorld = false)]
    [Description("A picture of the schematic or the board, with the coordinates of get_schematic or get_board along its edges. simulation is "
        + "the schematic with its operating point in it: green voltages, orange collector and diode currents, purple power; with at, a point "
        + "of a sweep, a frequency or a moment instead. Use it to judge "
        + "what the data does not tell: whether it reads well, and whether things are in each other's way. In simulation, a part on yellow with a warning sign gets more than it can take. Red is a problem: an open pin or "
        + "loose wire in the schematic, a lead that is not on its island on the board. A green dot is a lead on its own island; pin 1 is square. "
        + "Graphs of a measurement are made by plot.")]
    public async Task<ImageContentBlock> Screenshot(
        [Description(Project)] string project,
        [Description("What to show.")] DesignSide view,
        CancellationToken cancellationToken,
        [Description("Only this part of it, larger: [x, y, width, height], in mm for the board and in grid steps for the others. "
            + "Left out: everything.")]
        double[]? region = null,
        [Description(OldVersion)] int? version = null,
        [Description("Edits for this picture only, with the fields that edit_design gives them: nothing is saved.")]
        IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("Only with the view simulation: which point of a measurement to show in place of the operating point. "
            + "Give one of x, hertz and seconds. It is measured again with the setup of the design and the temporary edits.")]
        SimulationMoment? at = null,
        [Description("light or dark.")] Theme theme = Theme.Light) =>
        ImageContentBlock.FromBytes(
            await designs.GetScreenshotAsync(
                await FindAsync(project, cancellationToken), view, region, version, temporary ?? [], at, cancellationToken, theme),
            "image/png");

    [McpServerTool(Name = "list_components", ReadOnly = true, OpenWorld = false)]
    [Description("The components that add_part can use: id, pins with their place in the symbol, and footprints. Pin places are in grid steps "
        + "from the origin of the symbol, before it is turned. A transistor has its pin order in its id: npn-cbe has the collector on pin 1; "
        + "look it up in the datasheet. Besides these there is generic-N for any number of pins up to 64. Make your own with the edit define_component.")]
    public async Task<IReadOnlyList<ComponentSummary>> ListComponents(
        CancellationToken cancellationToken,
        [Description("Also list the components of this project. " + Project)] string? project = null) =>
        await designs.ListComponentsAsync(
            project is null ? null : await FindAsync(project, cancellationToken), cancellationToken);

    [McpServerTool(Name = "get_component", ReadOnly = true, OpenWorld = false)]
    [Description("One component in full, in the form that the edit define_component takes: its symbol and the sizes of its footprints. "
        + "Use it to start from when you make your own.")]
    public async Task<ComponentData> GetComponent(
        [Description("The id of the component, such as \"resistor\" or \"generic-5\".")] string component,
        CancellationToken cancellationToken,
        [Description("Look in this project first. " + Project)] string? project = null) =>
        await designs.GetComponentAsync(
            project is null ? null : await FindAsync(project, cancellationToken), component, cancellationToken);

    [McpServerTool(Name = "edit_design", Destructive = false, OpenWorld = false)]
    [Description("Changes a design. The edits are made in order, as one new version: all of them or, when one is not possible, none. "
        + "One undo takes them all back. Put everything that belongs together in one call. A later edit can use what an earlier one made. "
        + "Answers with the new version and the problems that are left; an edit may leave problems, so a design can be made in steps.")]
    public async Task<DesignStatus> EditDesign(
        [Description(Project)] string project,
        [Description(BasedOn)] int version,
        [Description("What the edits do, in one line for the history, such as \"Add the output stage\".")] string summary,
        [Description("The edits. The type says which one it is and which fields it has.")] IReadOnlyList<DesignEdit> edits,
        CancellationToken cancellationToken) =>
        await editor.EditAsync(await FindAsync(project, cancellationToken), version, summary, edits, cancellationToken);

    [McpServerTool(Name = "undo", Destructive = false, OpenWorld = false)]
    [Description("Takes the last change back, with all its edits: the design goes to the version that the current one was made from. "
        + "Call it again to go further back, with the version it answers.")]
    public async Task<DesignStatus> Undo(
        [Description(Project)] string project,
        [Description("The current version. It is refused when somebody changed the design since.")] int version,
        CancellationToken cancellationToken) =>
        await editor.UndoAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "redo", Destructive = false, OpenWorld = false)]
    [Description("Makes the change that was undone last again.")]
    public async Task<DesignStatus> Redo(
        [Description(Project)] string project,
        [Description("The current version. It is refused when somebody changed the design since.")] int version,
        CancellationToken cancellationToken) =>
        await editor.RedoAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "list_versions", ReadOnly = true, OpenWorld = false)]
    [Description("The history of a project, the newest first: each version with what changed and the version it was made from (parent). "
        + "Every version is kept, also one that was undone. Look at one with the version parameter of get_schematic, get_board or screenshot.")]
    public async Task<ProjectHistory> ListVersions(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description("At most this many.")] int limit = 30)
    {
        var history = await designs.GetHistoryAsync(await FindAsync(project, cancellationToken), cancellationToken);
        return history with { Versions = [.. history.Versions.Take(limit)] };
    }

    [McpServerTool(Name = "restore_version", Destructive = false, OpenWorld = false)]
    [Description("Makes the design what it was in an older version. That becomes a new version, so nothing is lost and it can be undone.")]
    public async Task<DesignStatus> RestoreVersion(
        [Description(Project)] string project,
        [Description("The current version. It is refused when somebody changed the design since.")] int version,
        [Description("The version to go back to, from list_versions.")] int oldVersion,
        CancellationToken cancellationToken) =>
        await editor.RestoreAsync(await FindAsync(project, cancellationToken), version, oldVersion, cancellationToken);

    private Task<Guid> FindAsync(string project, CancellationToken cancellationToken) =>
        catalog.FindAsync(project, deleted: false, cancellationToken);
}
