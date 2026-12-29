using System.Globalization;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A parameter that a design has, with a range to start from.</summary>
/// <param name="Name">As people know it, such as "RV1".</param>
/// <param name="TraceStep">A larger step, for when it is the second parameter.</param>
public sealed record SweepOption(
    SweepKind Kind, string? Subject, string Name, string Unit, decimal From, decimal To, decimal Step, decimal TraceStep)
{
    internal SweepParameter Parameter => new(Kind, Subject);

    internal static IReadOnlyList<SweepOption> Of(Design design)
    {
        var bench = design.Bench.InNumbers;
        return
        [
            .. WithBehavior(Behavior.Trimmer).Select(part => Over(new(SweepKind.Trimmer, part.Reference), 0, 100, 1, 25)),
            Over(new(SweepKind.Temperature), 0, 75, 5, 25),
            .. bench.Sweepers.Values.Select(sweeper => OfSweeper(sweeper, bench)).OfType<SweepOption>(),
            .. from supply in bench.Supplies.Values
               where supply.Kind == SupplyKind.Voltage
               select UpTo(new(SweepKind.Voltage, supply.Name), (decimal)supply.Value),
            .. from supply in bench.Supplies.Values
               where supply.Kind == SupplyKind.Current
               from option in new[] { Around(new(SweepKind.Current, supply.Name), Math.Abs(supply.Value)) }.OfType<SweepOption>()
               select option,
            .. WithBehavior(Behavior.CurrentSource).Select(part => Around(new(SweepKind.Current, part.Reference), part, "A")).OfType<SweepOption>(),
            .. WithBehavior(Behavior.Resistor).Select(part => Around(new(SweepKind.Resistance, part.Reference), part, "Ω")).OfType<SweepOption>(),
        ];

        IEnumerable<Part> WithBehavior(Behavior behavior) => design.Parts.Values.Where(part => part.Definition.Behavior == behavior);
    }

    /// <summary>Those that change the answer to small signals: also what stores energy, which does nothing at rest.</summary>
    internal static IReadOnlyList<SweepOption> OfSmallSignals(Design design) =>
    [
        .. Of(design),
        .. OfParts(design, Behavior.Capacitor, SweepKind.Capacitance, "F"),
        .. OfParts(design, Behavior.Inductor, SweepKind.Inductance, "H"),
    ];

    /// <summary>Those that change something over the time: the signals as well.</summary>
    internal static IReadOnlyList<SweepOption> OverTime(Design design) =>
    [
        .. from signal in design.Bench.Transient?.Signals ?? []
           where signal.Waveform is not null
           from option in OfSignal(design, signal)
           select option,
        .. OfSmallSignals(design),
    ];

    /// <summary>Whether a signal can have this value: a pulse has to fit in its period.</summary>
    private static bool Fits(Design design, SweepOption option, decimal value)
    {
        try
        {
            option.Parameter.Set(design, value);
            return true;
        }
        catch (DomainException)
        {
            return false;
        }
    }

    /// <summary>All of its range. Null when it has none.</summary>
    private static SweepOption? OfSweeper(Sweeper sweeper, Bench bench)
    {
        var parameter = new SweepParameter(SweepKind.Sweeper, sweeper.Name);
        var (from, to) = (Math.Min(sweeper.Start, sweeper.End), Math.Max(sweeper.Start, sweeper.End));
        if (from == to || Math.Max(-from, to) > 1e15)
        {
            return null;
        }

        var range = (decimal)to - (decimal)from;
        return Over(parameter, (decimal)from, (decimal)to, range / 50, range / 4) with { Unit = parameter.UnitIn(bench) };
    }

    private static IEnumerable<SweepOption> OfParts(Design design, Behavior behavior, SweepKind kind, string unit) =>
        design.Parts.Values.Where(part => part.Definition.Behavior == behavior)
            .Select(part => Around(new(kind, part.Reference), part, unit)).OfType<SweepOption>();

    private static IEnumerable<SweepOption> OfSignal(Design design, Signal signal)
    {
        SweepKind[] kinds =
        [
            signal.Kind == ExcitationKind.Voltage ? SweepKind.SignalVoltage : SweepKind.SignalCurrent,
            SweepKind.SignalFrequency, SweepKind.SignalEdge, SweepKind.SignalWidth, SweepKind.SignalDelay,
        ];
        foreach (var kind in kinds)
        {
            var parameter = new SweepParameter(kind, signal.Subject);
            var value = signal.Waveform!.ValueOf(kind);
            if (Around(parameter, Math.Abs(value ?? 0)) is { } around)
            {
                // What it is now is in the middle of half and twice that, and it always fits.
                var now = around.From * 2;
                yield return around with { From = Fits(design, around, around.From) ? around.From : now, To = Fits(design, around, around.To) ? around.To : now };
            }
            else if (value == 0 && kind == SweepKind.SignalDelay && Around(parameter, signal.Waveform.Cycle ?? (10 * signal.Waveform.StartEdge)) is { } cycle)
            {
                yield return cycle with { From = 0, To = cycle.From, Step = cycle.From / 10, TraceStep = cycle.From / 2 };
            }
        }
    }

    private static SweepOption Over(SweepParameter parameter, decimal from, decimal to, decimal step, decimal traceStep) =>
        new(parameter.Kind, parameter.Subject, parameter.Name, parameter.Unit, from, to, step, traceStep);

    private static SweepOption UpTo(SweepParameter parameter, decimal volts) => volts == 0
        ? Over(parameter, -1, 1, 0.05m, 0.5m)
        : Over(parameter, Math.Min(0, volts), Math.Max(0, volts), Math.Abs(volts) / 50, Math.Abs(volts) / 4);

    /// <summary>From half to twice what it is now. Null when that is not known.</summary>
    private static SweepOption? Around(SweepParameter parameter, Part part, string unit) => Around(parameter, Quantity.Parse(part.Value, unit));

    private static SweepOption? Around(SweepParameter parameter, double? now)
    {
        if (now is not (> 1e-15 and < 1e15 and var number))
        {
            return null;
        }

        var value = decimal.Parse(number.ToString("G6", CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture);
        return Over(parameter, value / 2, value * 2, value / 20, value / 2);
    }
}
