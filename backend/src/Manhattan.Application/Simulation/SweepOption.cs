using System.Globalization;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A parameter that a design has, with a range to start from.</summary>
/// <param name="Name">As people know it, such as "RV1".</param>
/// <param name="TraceStep">A larger step, for when it is the second parameter.</param>
public sealed record SweepOption(
    SweepKind Kind, string? Subject, string? Opposite, string Name, string Unit, decimal From, decimal To, decimal Step, decimal TraceStep)
{
    internal SweepParameter Parameter => new(Kind, Subject, Opposite);

    internal static IReadOnlyList<SweepOption> Of(Design design)
    {
        var sources = design.Bench.Sources;
        var nets = design.Wiring.Labels.Select(label => label.Name).Where(net => !NetLabel.IsGround(net)).Distinct().Order(NaturalOrder.Comparer);
        return
        [
            .. WithBehavior(Behavior.Trimmer).Select(part => Over(new(SweepKind.Trimmer, part.Reference), 0, 100, 1, 25)),
            Over(new(SweepKind.Temperature), 0, 75, 5, 25),
            .. from positive in sources
               from negative in sources
               where positive.Value > 0 && negative.Value == -positive.Value
               select UpTo(new(SweepKind.Supply, positive.Key, negative.Key), (decimal)positive.Value),
            .. nets.Select(net => UpTo(new(SweepKind.Voltage, net), (decimal)sources.GetValueOrDefault(net))),
            .. WithBehavior(Behavior.CurrentSource).Select(part => Around(new(SweepKind.Current, part.Reference), part, "A")).OfType<SweepOption>(),
            .. WithBehavior(Behavior.Resistor).Select(part => Around(new(SweepKind.Resistance, part.Reference), part, "Ω")).OfType<SweepOption>(),
        ];

        IEnumerable<Part> WithBehavior(Behavior behavior) => design.Parts.Values.Where(part => part.Definition.Behavior == behavior);
    }

    /// <summary>Those that change the answer to small signals: a capacitor does nothing at rest.</summary>
    internal static IReadOnlyList<SweepOption> OfSmallSignals(Design design) =>
    [
        .. Of(design),
        .. design.Parts.Values.Where(part => part.Definition.Behavior == Behavior.Capacitor)
            .Select(part => Around(new(SweepKind.Capacitance, part.Reference), part, "F")).OfType<SweepOption>(),
    ];

    /// <summary>The sweep of a design. As long as nobody set one: the first trimmer, or else the temperature.</summary>
    internal static Sweep SweepOf(Design design)
    {
        if (design.Bench.Sweep is { } sweep)
        {
            return sweep;
        }

        var first = Of(design)[0];
        return new(new(first.Parameter, first.From, first.To, first.Step), null, IsEnabled: false);
    }

    private static SweepOption Over(SweepParameter parameter, decimal from, decimal to, decimal step, decimal traceStep) =>
        new(parameter.Kind, parameter.Subject, parameter.Opposite, parameter.Name, parameter.Unit, from, to, step, traceStep);

    private static SweepOption UpTo(SweepParameter parameter, decimal volts) => volts == 0
        ? Over(parameter, -1, 1, 0.05m, 0.5m)
        : Over(parameter, Math.Min(0, volts), Math.Max(0, volts), Math.Abs(volts) / 50, Math.Abs(volts) / 4);

    /// <summary>From half to twice what it is now. Null when that is not known.</summary>
    private static SweepOption? Around(SweepParameter parameter, Part part, string unit)
    {
        if (Quantity.Parse(part.Value, unit) is not (> 1e-15 and < 1e15 and var number))
        {
            return null;
        }

        var value = decimal.Parse(number.ToString("G6", CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture);
        return Over(parameter, value / 2, value * 2, value / 20, value / 2);
    }
}
