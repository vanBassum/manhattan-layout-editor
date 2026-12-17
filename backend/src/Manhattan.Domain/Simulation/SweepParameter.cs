using System.Globalization;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;

namespace Manhattan.Domain.Simulation;

/// <summary>What a sweep changes.</summary>
public enum SweepKind
{
    /// <summary>A source on a net.</summary>
    Voltage,

    /// <summary>The sources on two nets: the value on one, and as much below 0 on the other.</summary>
    Supply,

    /// <summary>The value of a current source.</summary>
    Current,

    /// <summary>The value of a resistor.</summary>
    Resistance,
    Trimmer,

    /// <summary>Of all parts.</summary>
    Temperature,

    /// <summary>The value of a capacitor. It only does something for an analysis in which voltages change.</summary>
    Capacitance,

    /// <summary>The value of an inductor. Like a capacitor, it does nothing at rest.</summary>
    Inductance,

    /// <summary>The amplitude of the signal on a net: half of what is between its levels, around the same middle. Of a step it is how far it goes.</summary>
    SignalVoltage,

    /// <summary>The same for the signal of a current source.</summary>
    SignalCurrent,
    SignalFrequency,

    /// <summary>How long every edge of a signal takes.</summary>
    SignalEdge,
    SignalWidth,
    SignalDelay,
}

/// <param name="Subject">The net or the part. Null for the temperature.</param>
/// <param name="Opposite">The other net of a supply.</param>
public sealed record SweepParameter(SweepKind Kind, string? Subject = null, string? Opposite = null)
{
    public string Name => Kind switch
    {
        SweepKind.Temperature => "Temperature",
        SweepKind.Supply => $"{Subject} and {Opposite}",
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => $"{Subject} amplitude",
        SweepKind.SignalFrequency => $"{Subject} frequency",
        SweepKind.SignalEdge => $"{Subject} edge time",
        SweepKind.SignalWidth => $"{Subject} width",
        SweepKind.SignalDelay => $"{Subject} delay",
        _ => Subject ?? "",
    };

    public string Unit => Kind switch
    {
        SweepKind.Voltage or SweepKind.Supply or SweepKind.SignalVoltage => "V",
        SweepKind.Current or SweepKind.SignalCurrent => "A",
        SweepKind.Resistance => "Ω",
        SweepKind.Trimmer => "%",
        SweepKind.Capacitance => "F",
        SweepKind.Inductance => "H",
        SweepKind.SignalFrequency => "Hz",
        SweepKind.SignalEdge or SweepKind.SignalWidth or SweepKind.SignalDelay => "s",
        _ => "°C",
    };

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
                return design.SetTemperature(number);
            case SweepKind.Trimmer:
                return design.SetTrimmer(Required(Subject), number);
            case SweepKind.Voltage:
                return design.SetSource(Required(Subject), number);
            case SweepKind.Supply:
                return design.SetSource(Required(Subject), number).SetSource(Required(Opposite), -number);
            case SweepKind.Resistance:
                return SetValue(design, value, Behavior.Resistor, "resistor");
            case SweepKind.Current:
                return SetValue(design, value, Behavior.CurrentSource, "current source");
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

    /// <summary>Whether both change the same thing, so that they cannot have a value each.</summary>
    internal bool Overlaps(SweepParameter other) =>
        Kind == SweepKind.Temperature ? other.Kind == SweepKind.Temperature : Subjects.Intersect(other.Subjects).Any();

    internal SweepParameter RenamePart(string reference, string newReference) =>
        Kind is SweepKind.Trimmer or SweepKind.Resistance or SweepKind.Current or SweepKind.Capacitance or SweepKind.Inductance && Subject == reference
            ? this with { Subject = newReference }
            : this;

    /// <summary>A net and a part with the same name are not the same thing.</summary>
    private IEnumerable<(bool IsNet, string Name)> Subjects =>
        new[] { Subject, Opposite }.OfType<string>().Select(name => (Kind is SweepKind.Voltage or SweepKind.Supply, name));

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
        ? throw new DomainException(Kind == SweepKind.Supply ? "A supply needs two nets." : "Say which net or part the sweep changes.")
        : name;
}
