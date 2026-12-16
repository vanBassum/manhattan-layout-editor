using System.ComponentModel;
using Manhattan.Application.Designs;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using ModelContextProtocol.Server;

namespace Manhattan.Api.Mcp;

/// <summary>What a design is measured with, and a tool for every instrument.</summary>
[McpServerToolType]
internal sealed class SimulationTools(ProjectCatalog catalog, DesignReader designs, OperatingPoint operatingPoint)
{
    private const string Project = ProjectTools.ProjectParameter;
    private const string OldVersion = "The version to look at. Left out: the current one.";

    [McpServerTool(Name = "get_bench", ReadOnly = true, OpenWorld = false)]
    [Description("What a design is measured with: the sources, how the trimmers are set, the temperature and the SPICE models, and what is "
        + "still missing before anything can be measured. It belongs to the design: change it with the edits set_source, set_trimmer, "
        + "set_temperature and set_model of edit_design.")]
    public async Task<BenchView> GetBench(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null) =>
        await designs.GetBenchAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "measure_operating_point", ReadOnly = true, OpenWorld = false)]
    [Description("Measures how the circuit comes to rest with only direct voltages on it: the voltage on every net, the current and power of "
        + "every part, and whether each transistor is off, active or saturated. Look at the status first: without valid there are no "
        + "readings. It does not tell whether the circuit oscillates or warms up. Look at it in the schematic with the view simulation of screenshot.")]
    public async Task<OperatingPointView> MeasureOperatingPoint(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description("Edits as edit_design takes them, for this measurement only: nothing is saved. Use it to try other values or settings.")]
        IReadOnlyList<CircuitEdit>? temporary = null) =>
        await operatingPoint.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], cancellationToken);

    private Task<Guid> FindAsync(string project, CancellationToken cancellationToken) =>
        catalog.FindAsync(project, deleted: false, cancellationToken);
}
