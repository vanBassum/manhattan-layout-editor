using System.ComponentModel;
using Manhattan.Application.Designs;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using ModelContextProtocol.Server;

namespace Manhattan.Api.Mcp;

/// <summary>What a design is measured with, and a tool for every instrument.</summary>
[McpServerToolType]
internal sealed class SimulationTools(ProjectCatalog catalog, DesignReader designs, OperatingPoint operatingPoint, SweepRunner sweep)
{
    private const string Project = ProjectTools.ProjectParameter;
    private const string OldVersion = "The version to look at. Left out: the current one.";

    [McpServerTool(Name = "get_bench", ReadOnly = true, OpenWorld = false)]
    [Description("What a design is measured with: the sources, how the trimmers are set, the temperature and the SPICE models, and what is "
        + "still missing before anything can be measured. It belongs to the design: change it with the edits set_source, set_trimmer, "
        + "set_temperature, set_model, set_sweep and set_channels of edit_design. What the parts can take is in get_limits.")]
    public async Task<BenchView> GetBench(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null) =>
        await designs.GetBenchAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "get_limits", ReadOnly = true, OpenWorld = false)]
    [Description("What the parts of a design can take, as their datasheets say: voltage, current and power. For every part it gives the limits that "
        + "count and those that are not known (notSet). To fill them in, read the datasheet of the maker and package that are used, and give its "
        + "absolute maximum ratings with the edit set_limits, each with its page. Never fill in a number from memory, or the limit of another maker "
        + "or package. A transistor or diode gets its limits by its value and package; choose them for resistors and capacitors with use_limits. "
        + "Where a warning says that there is a doubt, ask the user which part it is.")]
    public async Task<LimitsView> GetLimits(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null) =>
        await designs.GetLimitsAsync(await FindAsync(project, cancellationToken), version, cancellationToken);

    [McpServerTool(Name = "measure_operating_point", ReadOnly = true, OpenWorld = false)]
    [Description("Measures how the circuit comes to rest with only direct voltages on it: the voltage on every net, the current and power of "
        + "every part, and whether each transistor is off, active or saturated. Look at the status first: without valid there are no "
        + "readings. Limits says which parts get more than they can take, as far as get_limits knows: a valid measurement can have those. "
        + "It does not tell whether the circuit oscillates or warms up, and nothing about a safe operating area. Look at it in the schematic with the view simulation of screenshot.")]
    public async Task<OperatingPointView> MeasureOperatingPoint(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description("Edits as edit_design takes them, for this measurement only: nothing is saved. Use it to try other values or settings.")]
        IReadOnlyList<CircuitEdit>? temporary = null) =>
        await operatingPoint.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], cancellationToken);

    [McpServerTool(Name = "measure_sweep", ReadOnly = true, OpenWorld = false)]
    [Description("Measures the operating point again and again while one or two parameters change: a source, a symmetrical supply, a trimmer, "
        + "a resistor, a current source or the temperature. It uses the sweep of the design, as get_bench gives it; to try another one, "
        + "give set_sweep as a temporary edit. The columns have a value for every point: first all x values of the first trace, then "
        + "all of the next. A point without an answer that can be trusted is null, and failed says why. Limits says where "
        + "parts get more than they can take. All parts have the same "
        + "temperature and nothing warms itself up, so it does not tell whether a circuit runs away.")]
    public async Task<SweepResult> MeasureSweep(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description("Edits as edit_design takes them, for this measurement only: nothing is saved.")]
        IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("The readings to give, such as \"Ic(Q2)\" or \"VOUT\". Left out: the channels of the design. Every one adds a number for each point.")]
        IReadOnlyList<string>? readings = null) =>
        await sweep.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], readings, cancellationToken);

    private Task<Guid> FindAsync(string project, CancellationToken cancellationToken) =>
        catalog.FindAsync(project, deleted: false, cancellationToken);
}
