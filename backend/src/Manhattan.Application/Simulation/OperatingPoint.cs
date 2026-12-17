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
        return ViewOf(await MeasureAsync(design, cancellationToken), loaded.Number, design, temporary);
    }

    /// <summary>Measures a version with the changes on it that are not saved yet, and draws what it measured in the schematic.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<DrawnOperatingPoint> MeasureAndDrawAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var measured = await MeasureAsync(draft.Design, cancellationToken);
        var measurement = ViewOf(measured, draft.Version.Number, draft.Design, draft.Edits);
        return new(
            measurement,
            BenchView.Of(draft.Version.Number, draft.Design),
            measurement.Readings is { } readings ? MeasuredThing.Of(readings) : [],
            measured.Readings is { } volts ? MeasuredTrace.Of(draft.Design, volts, measured.Traces) : [],
            DrawingView.Of(ReadingsDrawing.Of(draft.Design, measured.Readings, measured.Traces)));
    }

    /// <summary>The schematic with what was measured in it. Refused when nothing could be measured.</summary>
    internal async Task<Drawing> DrawAsync(Design design, CancellationToken cancellationToken)
    {
        var measured = await MeasureAsync(design, cancellationToken);
        return measured.Readings is { } readings
            ? ReadingsDrawing.Of(design, readings, measured.Traces)
            : throw new DomainException(
                $"Nothing was measured. {measured.Problem ?? string.Join(' ', measured.Circuit.Gaps.Select(gap => gap.Message))}");
    }

    /// <param name="Readings">Null when there are none that can be trusted.</param>
    private sealed record Measurement(
        Circuit Circuit,
        OperatingPointReadings? Readings = null,
        MeasurementMethod? Method = null,
        string? Problem = null)
    {
        /// <summary>Empty without readings.</summary>
        public IReadOnlyList<WireTrace> Traces { get; init; } = [];
    }

    private static OperatingPointView ViewOf(Measurement measured, int version, Design design, IReadOnlyList<CircuitEdit> temporary) =>
        new(
            measured.Readings is not null
                ? MeasurementStatus.Valid
                : measured.Circuit.Gaps.Count > 0 ? MeasurementStatus.NotMeasured : MeasurementStatus.Invalid,
            version,
            temporary,
            [.. measured.Circuit.Gaps],
            measured.Problem,
            design.Bench.Temperature,
            [.. design.Bench.Trimmers.Select(trimmer => new TrimmerSetting(trimmer.Key, trimmer.Value))],
            measured.Readings,
            measured.Method);

    private async Task<Measurement> MeasureAsync(Design design, CancellationToken cancellationToken)
    {
        var circuit = new Circuit(design);
        if (circuit.Gaps.Count > 0)
        {
            return new(circuit);
        }

        try
        {
            var solution = await simulator.SolveAsync(circuit, Tolerances, cancellationToken);
            var balance = CurrentBalance.WorstOf(circuit, solution);
            var method = new MeasurementMethod(solution.Simulator, Tolerances, balance);
            if (!balance.IsRight)
            {
                return new(circuit, null, method, $"The answer of the simulator is wrong: the currents on {balance.Net} do not add up.");
            }

            var ampsInto = PinCurrents.Of(circuit, solution).GroupBy(current => current.At.Pin, current => current.Amps)
                .ToDictionary(pin => pin.Key, pin => pin.Sum());
            return new(circuit, OperatingPointReadings.Of(circuit, solution), method) { Traces = WireCurrents.Of(design, ampsInto) };
        }
        catch (NoSolutionException problem)
        {
            return new(circuit, Problem: problem.Message);
        }
    }
}
