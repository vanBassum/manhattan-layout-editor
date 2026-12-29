using System.ComponentModel;
using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Manhattan.Api.Mcp;

/// <summary>What a design is measured with, and a tool for every instrument.</summary>
[McpServerToolType]
internal sealed class SimulationTools(
    ProjectCatalog catalog, DesignReader designs, OperatingPoint operatingPoint, SweepRunner sweeps, AcAnalysis ac, TransientAnalysis transient,
    Plots plots)
{
    /// <summary>The only one that describes a sweep in full.</summary>
    internal const string MeasureSweepTool = "measure_sweep";

    private const string Project = ProjectTools.ProjectParameter;
    private const string OldVersion = "The version to look at. Left out: the current one.";

    /// <summary>The name of the parameter with edits for one measurement.</summary>
    internal const string Temporary = "temporary";

    private const string TemporaryEdits = "Edits for this measurement only, with the fields that edit_design gives them: nothing is saved. "
        + "Use it to try other values or settings.";

    [McpServerTool(Name = "get_bench", ReadOnly = true, OpenWorld = false)]
    [Description("What a design is measured with: the instruments on its bench (supplies, meters, plotters, a sweeper and the environment), the "
        + "trimmers and SPICE models, and what is still missing before anything can be measured. It belongs to the design: change it "
        + "with edit_design, by the edits set_supply, set_meter, set_plotter, set_sweeper, rename_instrument, set_trimmer, set_environment, "
        + "set_model, set_ac, set_ac_channels, set_transient, set_transient_channels and set_spectrum. What the parts can take is in get_limits.")]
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
    [Description("Measures how the circuit comes to rest with only direct voltages on it: the voltage on every net, and the voltages, current and power "
        + "of every part. What they mean for the circuit is for you to judge. Look at the status first: without valid there are no "
        + "readings. Limits says which parts get more than they can take, as far as get_limits knows: a valid measurement can have those. "
        + "It does not tell whether the circuit oscillates or warms up, and nothing about a safe operating area. Look at it in the schematic with the view simulation of screenshot.")]
    public async Task<OperatingPointView> MeasureOperatingPoint(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description(TemporaryEdits)]
        IReadOnlyList<CircuitEdit>? temporary = null) =>
        await operatingPoint.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], cancellationToken);

    [McpServerTool(Name = MeasureSweepTool, ReadOnly = true, OpenWorld = false)]
    [Description("Measures the operating point again and again while one or two parameters change. By itself it goes along the sweeper on the "
        + "bench, as a run in the viewer does; give sweep for something else: a supply, a current source, a resistor, a trimmer or the "
        + "temperature. The columns have a value for every point: first all x values of the first trace, then all of the next. "
        + "A point without an answer that can be trusted is null, and failed says why. Limits says where "
        + "parts get more than they can take. All parts have the same "
        + "temperature and nothing warms itself up, so it does not tell whether a circuit runs away.")]
    public async Task<SweepResult> MeasureSweep(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description(TemporaryEdits)]
        IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("What changes. Left out: the sweeper on the bench.")] SweepData? sweep = null,
        [Description("The readings to give, such as \"Ic(Q2)\", \"VOUT\" or \"V1.Current\", or formulas with them, such as \"VCE.Current / IB.Current\". "
            + "Left out: what the plotters on the bench show. Every one adds a number for each point.")]
        IReadOnlyList<string>? readings = null) =>
        await sweeps.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], sweep, readings, cancellationToken);

    [McpServerTool(Name = "measure_frequency_response", ReadOnly = true, OpenWorld = false)]
    [Description("Measures how the circuit answers small signals around its operating point, over a range of frequencies: gain, magnitude, phase, "
        + "unwrapped phase and group delay. It uses the setup and the channels of the design, as get_bench gives them in ac and acChannels. Somebody "
        + "has to choose the supply where the signal comes in (the excitation of set_ac): ask the user when it is not clear. To try something "
        + "else, give set_ac and set_ac_channels as temporary edits. Of the frequencies there are about 200 at most, with the highest and the lowest "
        + "of every stretch: measured says how many there were, and with from and to you get a part in detail. A trace without an answer that can be trusted has no curves, and "
        + "failed says why. Warnings and notes say what to look out for. The measurement is linear: it does not see clipping, distortion or "
        + "whether the circuit oscillates, and an amplitude is never held against what a part can take.")]
    public async Task<AcResult> MeasureFrequencyResponse(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description(TemporaryEdits)]
        IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("Give it to find where the gain is 3 dB less than at a reference. Left out: no −3 dB points.")]
        CutoffReference? cutoff = null,
        [Description("From which frequency to give points, in Hz.")] double? from = null,
        [Description("Up to which frequency to give points, in Hz.")] double? to = null) =>
        await ac.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], cutoff, from, to, cancellationToken);

    [McpServerTool(Name = "measure_transient", ReadOnly = true, OpenWorld = false)]
    [Description("Measures what the circuit does over the time, with a sine, pulse, square, triangle or step on one or more of its supplies: voltages, "
        + "currents and power. It uses the setup and the channels of the design, as get_bench gives them in transient and transientChannels. Somebody has "
        + "to choose the signals with set_transient: ask the user when it is not clear. To try something else, give set_transient and "
        + "set_transient_channels as temporary edits. The measurement starts at rest, so the first part can be the circuit settling. Every curve has what an oscilloscope "
        + "measures of it, such as its frequency, rise time and overshoot, and its "
        + "lowest and highest value with their time, over all steps. Of the steps themselves there are about 200 at most: steps says how many there "
        + "were, and with from and to you get a part in detail. The accuracy is an indication of the error and no guarantee. Look at the warnings, and "
        + "at notVerified. A trace that could not be measured to the end has no curves, and failed says why. Limits says "
        + "which parts get more than they can take: a voltage at any moment, a power and a continuous current on average over a period, and a peak "
        + "current only for pulses that its datasheet gives it for. What is unknown there is not safe, and the reason says what is missing. An oscillation that does not start by itself "
        + "in the simulator can still be there in reality, so no oscillation here does not prove that the circuit is stable.")]
    public async Task<TransientResult> MeasureTransient(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description(TemporaryEdits)]
        IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("From when to give points, in s. The error is only given without from and to.")] double? from = null,
        [Description("Until when to give points, in s.")] double? to = null) =>
        await transient.MeasureAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], from, to, cancellationToken);

    [McpServerTool(Name = "measure_spectrum", ReadOnly = true, OpenWorld = false)]
    [Description("Measures which frequencies are in the channels of measure_transient: the fundamental, the harmonics and the distortion (THD), in "
        + "the same simulation and with the same setup, signals and channels. It needs a signal that repeats and at least 4 periods of it; 30 periods is a good Stop. "
        + "When it does not fit, the problem says which stop or maxStep does: give that in set_transient. All values are RMS, and dBc is against the "
        + "fundamental. A harmonic without rms is below the limit: nothing more is known of it than that. Say so, and do not give it as a value. "
        + "When isSettled is false the distortion still changes: measure longer before you trust it. There is no noise of parts in this, so what is "
        + "between the harmonics is no noise floor. It tells how well the models are calculated and not how good the models are: a real circuit "
        + "also warms up. A clean spectrum does not prove that the circuit is stable.")]
    public async Task<SpectrumReport> MeasureSpectrum(
        [Description(Project)] string project,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description(TemporaryEdits)]
        IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("Whether to give the value at every frequency as well. That is a lot to read: the peaks and the harmonics are always there.")]
        bool values = false) =>
        await transient.MeasureSpectrumAsync(await FindAsync(project, cancellationToken), version, temporary ?? [], values, cancellationToken);

    [McpServerTool(Name = "plot", ReadOnly = true, OpenWorld = false)]
    [Description("A graph of a measurement as a picture, as the viewer shows it: a sweep, a frequency response (Bode), a measurement over "
        + "the time, or its spectrum with the harmonics and the limit of the calculation in grey. It is measured with the setup of the design, "
        + "like the measure_ tools, which give the numbers. Every unit gets an axis, and there are two: choose channels with at most two units. "
        + "The text beside it says what is on the axes, and what to look out for. To see the circuit at one point, use screenshot with at.")]
    public async Task<IEnumerable<ContentBlock>> Plot(
        [Description(Project)] string project,
        [Description("Which measurement: sweep, frequencyResponse, transient or spectrum.")] PlotKind analysis,
        CancellationToken cancellationToken,
        [Description(OldVersion)] int? version = null,
        [Description(TemporaryEdits)] IReadOnlyList<CircuitEdit>? temporary = null,
        [Description("The readings to show, such as \"VOUT\" or \"Ic(Q1)\"; of a frequency response also a ratio such as \"VOUT/VIN\", "
            + "and of a sweep also a formula. Left out: the channels of the design, and of a sweep what its first plotter shows.")]
        IReadOnlyList<string>? channels = null,
        [Description("Of a sweep: what changes, as for measure_sweep.")] SweepData? sweep = null,
        [Description("Of a sweep with channels: the reading or the formula along the horizontal axis. Left out: what changes.")] string? along = null,
        [Description("Of a frequency response with channels: what to show of each. Left out: gain and phase. A reading without a ratio has a magnitude instead of a gain.")]
        IReadOnlyList<AcQuantity>? quantities = null,
        [Description("[from, to] along the horizontal axis, in its unit. Of a frequency response and over the time, that part is measured in detail.")]
        double[]? x = null,
        [Description("[from, to] of the left axis.")] double[]? y = null,
        [Description("[from, to] of the right axis.")] double[]? y2 = null,
        [Description("Whether the horizontal axis is logarithmic. Left out: as the analysis has it.")] bool? logX = null,
        [Description("Whether the left axis is logarithmic.")] bool logY = false,
        [Description("Whether the right axis is logarithmic.")] bool logY2 = false,
        [Description("In pixels, from 400 to 2400.")] int width = 1200,
        [Description("In pixels, from 300 to 1600.")] int height = 675,
        [Description("light or dark.")] Theme theme = Theme.Light)
    {
        var picture = await plots.PlotAsync(
            await FindAsync(project, cancellationToken),
            new()
            {
                Analysis = analysis,
                Version = version,
                Temporary = temporary ?? [],
                Channels = channels,
                Quantities = quantities,
                Sweep = sweep,
                Along = along,
                X = x,
                Y = y,
                Y2 = y2,
                LogX = logX,
                LogY = logY,
                LogY2 = logY2,
                Width = width,
                Height = height,
                Theme = theme,
            },
            cancellationToken);
        return [ImageContentBlock.FromBytes(picture.Png, "image/png"), new TextContentBlock { Text = picture.Caption }];
    }

    private Task<Guid> FindAsync(string project, CancellationToken cancellationToken) =>
        catalog.FindAsync(project, deleted: false, cancellationToken);
}
