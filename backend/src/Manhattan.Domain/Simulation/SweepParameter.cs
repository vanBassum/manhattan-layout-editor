using System.Globalization;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;

namespace Manhattan.Domain.Simulation;

/// <summary>What a sweep changes.</summary>
public enum SweepKind
{
    /// <summary>What a voltage supply is set to.</summary>
    Voltage,

    /// <summary>What a current supply is set to, or the value of a current source in the schematic.</summary>
    Current,

    /// <summary>Where a sweeper on the bench is in its range, and with it everything whose formula names it.</summary>
    Sweeper,

    /// <summary>The value of a resistor.</summary>
    Resistance,
    Trimmer,

    /// <summary>Of all parts.</summary>
    Temperature,

    /// <summary>The value of a capacitor. It only does something for an analysis in which voltages change.</summary>
    Capacitance,

    /// <summary>The value of an inductor. Like a capacitor, it does nothing at rest.</summary>
    Inductance,

    /// <summary>The amplitude of the signal of a voltage supply: half of what is between its levels, around the same middle. Of a step it is how far it goes.</summary>
    SignalVoltage,

    /// <summary>The same for a current.</summary>
    SignalCurrent,
    SignalFrequency,

    /// <summary>How long every edge of a signal takes.</summary>
    SignalEdge,
    SignalWidth,
    SignalDelay,
}

/// <param name="Subject">The instrument or the part. Null for the temperature.</param>
public sealed record SweepParameter(SweepKind Kind, string? Subject = null)
{
    public string Name => Kind switch
    {
        SweepKind.Temperature => "Temperature",
        SweepKind.Sweeper => $"{Subject}.Value",
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => $"{Subject} amplitude",
        SweepKind.SignalFrequency => $"{Subject} frequency",
        SweepKind.SignalEdge => $"{Subject} edge time",
        SweepKind.SignalWidth => $"{Subject} width",
        SweepKind.SignalDelay => $"{Subject} delay",
        _ => Subject ?? "",
    };

    public string Unit => Kind switch
    {
        SweepKind.Voltage or SweepKind.SignalVoltage => "V",
        SweepKind.Current or SweepKind.SignalCurrent => "A",
        SweepKind.Sweeper => "", // it is on the bench
        SweepKind.Resistance => "Ω",
        SweepKind.Trimmer => "%",
        SweepKind.Capacitance => "F",
        SweepKind.Inductance => "H",
        SweepKind.SignalFrequency => "Hz",
        SweepKind.SignalEdge or SweepKind.SignalWidth or SweepKind.SignalDelay => "s",
        _ => "°C",
    };

    /// <summary>With that of a sweeper, which can be anything.</summary>
    public string UnitIn(Bench bench) =>
        Kind == SweepKind.Sweeper && bench.Sweepers.TryGetValue(Subject ?? "", out var sweeper) ? sweeper.Unit : Unit;

    /// <summary>Whether it changes a signal of a measurement over the time, and nothing of the circuit itself.</summary>
    public bool IsOfSignal => Kind is SweepKind.SignalVoltage or SweepKind.SignalCurrent or SweepKind.SignalFrequency
        or SweepKind.SignalEdge or SweepKind.SignalWidth or SweepKind.SignalDelay;

    /// <summary>Whether it only does something while voltages change.</summary>
    internal bool DoesNothingAtRest => IsOfSignal || Kind is SweepKind.Capacitance or SweepKind.Inductance;

    /// <summary>The design with this value. It is refused like any other change that is not possible.</summary>
    public Design Set(Design design, decimal value)
    {
        var number = (double)value;
        switch (Kind)
        {
            case SweepKind.Temperature:
                return design.SetEnvironment(new(number));
            case SweepKind.Trimmer:
                return design.SetTrimmer(Required(Subject), number);
            case SweepKind.Voltage:
                return SetSupply(design, number, SupplyKind.Voltage)
                    ?? throw new DomainException($"There is no voltage supply {Required(Subject)} on the bench.");
            case SweepKind.Sweeper:
                return design.WithSweeperAt(Required(Subject), number);
            case SweepKind.Resistance:
                return SetValue(design, value, Behavior.Resistor, "resistor");
            case SweepKind.Current:
                return SetSupply(design, number, SupplyKind.Current) ?? SetValue(design, value, Behavior.CurrentSource, "current source");
            case SweepKind.Capacitance:
                return SetValue(design, value, Behavior.Capacitor, "capacitor");
            case SweepKind.Inductance:
                return SetValue(design, value, Behavior.Inductor, "inductor");
            case var _ when IsOfSignal:
                return design.SetSignal(this, number);
            default:
                throw new DomainException($"There is no sweep of {Kind}.");
        }
    }

    /// <summary>Whether both change the same thing, so that they cannot have a value each. An instrument and a part never have the same name.</summary>
    internal bool Overlaps(SweepParameter other) => Subject == other.Subject;

    internal SweepParameter Rename(string subject, string newSubject) => Subject == subject ? this with { Subject = newSubject } : this;

    /// <returns>Null without a supply of this kind and name.</returns>
    private Design? SetSupply(Design design, double value, SupplyKind kind) =>
        design.Bench.Supplies.TryGetValue(Required(Subject), out var supply) && supply.Kind == kind
            ? design.SetSupply(supply with { Value = value, Formula = "" })
            : null;

    private Design SetValue(Design design, decimal value, Behavior behavior, string name)
    {
        var reference = Required(Subject);
        var changed = design.SetValue(reference, value.ToString(CultureInfo.InvariantCulture));
        if (changed.Parts[reference].Definition.Behavior != behavior)
        {
            throw new DomainException($"{reference} is no {name}.");
        }

        if (value <= 0)
        {
            throw new DomainException($"The value of {reference} has to stay above 0.");
        }

        return Quantity.Parse(changed.Parts[reference].Value, Unit) is not null
            ? changed
            : throw new DomainException($"{reference} cannot be {changed.Parts[reference].Value} {Unit}: that is too large.");
    }

    private string Required(string? name) => string.IsNullOrEmpty(name)
        ? throw new DomainException("Say which instrument or part the sweep changes.")
        : name;
}
