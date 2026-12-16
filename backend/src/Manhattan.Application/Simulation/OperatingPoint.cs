using Manhattan.Application.Designs;
using Manhattan.Application.Drafts;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Measures how a circuit comes to rest: the voltage on every net, and the current and power of every part.</summary>
public sealed class OperatingPoint(IProjectRepository projects, ICircuitSimulator simulator)
{
    public static readonly Tolerances Tolerances = new(Relative: 1e-6, Volts: 1e-9, Amps: 1e-12);

    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    public async Task<OperatingPointView> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        var design = temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design;
        return await MeasureAsync(loaded.Number, design, temporary, cancellationToken);
    }

    /// <summary>Measures a version with the changes on it that are not saved yet, and draws what it measured in the schematic.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<DrawnOperatingPoint> MeasureAndDrawAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var measurement = await MeasureAsync(draft.Version.Number, draft.Design, draft.Edits, cancellationToken);
        return new(
            measurement,
            BenchView.Of(draft.Version.Number, draft.Design),
            measurement.Readings is { } readings ? MeasuredThing.Of(readings) : [],
            DrawingView.Of(ReadingsDrawing.Of(draft.Design, measurement.Readings)));
    }

    /// <summary>The schematic with what was measured in it. Refused when nothing could be measured.</summary>
    internal async Task<Drawing> DrawAsync(Design design, CancellationToken cancellationToken)
    {
        var measured = await MeasureCircuitAsync(design, cancellationToken);
        return measured.Readings is { } readings
            ? ReadingsDrawing.Of(design, readings)
            : throw new DomainException(
                $"Nothing was measured. {measured.Problem ?? string.Join(' ', measured.Circuit.Gaps.Select(gap => gap.Message))}");
    }

    private async Task<OperatingPointView> MeasureAsync(
        int version, Design design, IReadOnlyList<CircuitEdit> temporary, CancellationToken cancellationToken)
    {
        var (circuit, readings, method, problem) = await MeasureCircuitAsync(design, cancellationToken);
        return new(
            readings is not null
                ? MeasurementStatus.Valid
                : circuit.Gaps.Count > 0 ? MeasurementStatus.NotMeasured : MeasurementStatus.Invalid,
            version,
            temporary,
            [.. circuit.Gaps],
            problem,
            design.Bench.Temperature,
            [.. design.Bench.Trimmers.Select(trimmer => new TrimmerSetting(trimmer.Key, trimmer.Value))],
            readings,
            method);
    }

    private async Task<(Circuit Circuit, OperatingPointReadings? Readings, MeasurementMethod? Method, string? Problem)> MeasureCircuitAsync(
        Design design, CancellationToken cancellationToken)
    {
        var circuit = new Circuit(design);
        if (circuit.Gaps.Count > 0)
        {
            return (circuit, null, null, null);
        }

        try
        {
            var solution = await simulator.SolveAsync(circuit, Tolerances, cancellationToken);
            var balance = CurrentBalance.WorstOf(circuit, solution);
            var method = new MeasurementMethod(solution.Simulator, Tolerances, balance);
            return balance.IsRight
                ? (circuit, OperatingPointReadings.Of(circuit, solution), method, null)
                : (circuit, null, method, $"The answer of the simulator is wrong: the currents on {balance.Net} do not add up.");
        }
        catch (NoSolutionException problem)
        {
            return (circuit, null, null, problem.Message);
        }
    }
}
