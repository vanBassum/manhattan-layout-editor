using System.Numerics;
using Manhattan.Application.Designs;
using Manhattan.Application.Drafts;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Measures how a circuit comes to rest: the voltage on every net, and the current and power of every part.</summary>
public sealed class OperatingPoint(IProjectRepository projects, ICircuitSimulator simulator) : IPointAnalysis
{
    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    public async Task<OperatingPointView> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        var design = temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design;
        var measured = await MeasureAsync(design, cancellationToken);
        return ViewOf(measured, LimitsOf(design, measured)?.Summary, loaded.Number, design, temporary);
    }

    /// <summary>Measures a version with the changes on it that are not saved yet, and draws what it measured in the schematic.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<DrawnOperatingPoint> MeasureAndDrawAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var design = draft.Design;
        var measured = await MeasureAsync(design, cancellationToken);
        var stretches = StretchesOf(design, measured);
        var limits = LimitsOf(design, measured);
        var measurement = ViewOf(measured, limits?.Summary, draft.Version.Number, design, draft.Edits);
        var things = measured.Readings is { } readings ? MeasuredThing.Of(readings) : [];
        return new(
            measurement,
            BenchView.Of(draft.Version.Number, design),
            things,
            MeasuredStretch.Of(design, measured.Circuit, things, stretches),
            limits?.Checks ?? [],
            DrawingView.Of(ReadingsDrawing.Of(
                design, measured.Readings is { } toDraw ? DrawnReadings.Of(toDraw) : null, stretches, ExceededIn(limits?.Summary))));
    }

    /// <summary>The schematic with what was measured in it. Refused when nothing could be measured.</summary>
    internal async Task<Drawing> DrawAsync(Design design, CancellationToken cancellationToken)
    {
        var measured = await MeasureAsync(design, cancellationToken);
        return measured.Readings is { } readings
            ? ReadingsDrawing.Of(design, DrawnReadings.Of(readings), StretchesOf(design, measured), ExceededIn(LimitsOf(design, measured)?.Summary))
            : throw new DomainException(
                $"Nothing was measured. {measured.Problem ?? string.Join(' ', measured.Circuit.Gaps.Select(gap => gap.Message))}");
    }

    IReadOnlyList<AvailableReading> IPointAnalysis.ReadingsOf(Circuit circuit) =>
    [
        .. AvailableReading.Of(circuit),
        .. circuit.Settings.Select(setting => new AvailableReading(ReadingGroup.Settings, setting.Name, setting.Name, setting.Unit)),
    ];

    async Task<IReadOnlyList<PointResult>> IPointAnalysis.MeasureAsync(IReadOnlyList<Circuit> circuits, CancellationToken cancellationToken)
    {
        var answers = await simulator.SolveAsync(circuits, Tolerances.AtRest, cancellationToken);
        return [.. circuits.Zip(answers, Measurement.Of).Select(ResultOf)];
    }

    private static PointResult ResultOf(Measurement measured) => new(
        measured.Readings is { } readings
            ? MeasuredThing.Of(readings).SelectMany(thing => thing.Readings).Select(reading => (reading.Name, reading.Value))
                .Concat(measured.Circuit.Settings.Select(setting => (setting.Name, (double?)setting.Value)))
                .ToDictionary(reading => reading.Name, reading => reading.Item2)
            : null,
        measured.Method,
        measured.Problem,
        measured.Solution);

    private static OperatingPointView ViewOf(
        Measurement measured, LimitSummary? limits, int version, Design design, IReadOnlyList<CircuitEdit> temporary) =>
        new(
            measured.Readings is not null
                ? MeasurementStatus.Valid
                : measured.Circuit.Gaps.Count > 0 ? MeasurementStatus.NotMeasured : MeasurementStatus.Invalid,
            version,
            temporary,
            [.. measured.Circuit.Gaps],
            measured.Problem,
            measured.Circuit.Temperature,
            [.. design.Bench.Trimmers.Select(trimmer => new TrimmerSetting(trimmer.Key, trimmer.Value))],
            measured.Readings,
            measured.Method,
            limits);

    /// <returns>Null without a solution: then there is nothing to hold against a limit.</returns>
    private static (IReadOnlyList<LimitCheck> Checks, LimitSummary Summary)? LimitsOf(Design design, Measurement measured)
    {
        if (measured.Solution is not { } solution)
        {
            return null;
        }

        var checker = new LimitChecker(design);
        var checks = checker.Check(measured.Circuit, solution);
        return (checks, checker.Summarize(checks));
    }

    private static HashSet<string> ExceededIn(LimitSummary? limits) => [.. (limits?.Exceeded ?? []).Select(check => check.Part)];

    private async Task<Measurement> MeasureAsync(Design design, CancellationToken cancellationToken)
    {
        var circuit = new Circuit(design);
        return circuit.Gaps.Count == 0
            ? Measurement.Of(circuit, (await simulator.SolveAsync([circuit], Tolerances.AtRest, cancellationToken))[0])
            : new(circuit);
    }

    /// <returns>None without a solution.</returns>
    private static IReadOnlyList<WireStretch> StretchesOf(Design design, Measurement measured)
    {
        if (measured.Solution is not { } solution)
        {
            return [];
        }

        var ampsInto = PinCurrents.Of(measured.Circuit, solution).GroupBy(current => current.At.Pin, current => current.Amps)
            .ToDictionary(pin => pin.Key, pin => new Complex(pin.Sum(), 0));
        return WireCurrents.Of(design, ampsInto);
    }
}
