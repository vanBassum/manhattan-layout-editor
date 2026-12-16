using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Edits;

[Description("Puts a direct voltage between a net and ground for measurements, in place of what is on it, or takes it away.")]
public sealed record SetSource : CircuitEdit
{
    [Description("The name of a net label, such as \"V+\". An input needs a source too, of 0 V, when only capacitors are connected to it.")]
    public required string Net { get; init; }

    [Description("The voltage. Null takes the source away.")]
    public required double? Volts { get; init; }

    public override Design Apply(Design design) => design.SetSource(Net, Volts);
}

[Description("Says how a trimmer is set for measurements.")]
public sealed record SetTrimmer : CircuitEdit
{
    public required string Reference { get; init; }

    [Description("How far the wiper is from pin 1, from 0 to 100: at 0 it is at pin 1. Null when it is not known; nothing can be measured then.")]
    public required double? Percent { get; init; }

    public override Design Apply(Design design) => design.SetTrimmer(Reference, Percent);
}

[Description("Sets the temperature of all parts for measurements. It is 25 °C when nobody sets it.")]
public sealed record SetTemperature : CircuitEdit
{
    public required double Celsius { get; init; }

    public override Design Apply(Design design) => design.SetTemperature(Celsius);
}

[Description("Says how all transistors or diodes with a value behave, with a SPICE model, or takes that model away.")]
public sealed record SetModel : CircuitEdit
{
    [Description("The value of the parts it is for, such as \"BC546\".")]
    public required string Value { get; init; }

    [Description("One .model of the type NPN, PNP or D, as it is in a SPICE library. Subcircuits cannot be used. Null takes the model away.")]
    public required string? Text { get; init; }

    [Description("Where the model comes from, such as \"LTspice standard.bjt\". Needed with a text.")]
    public string? Origin { get; init; }

    public override Design Apply(Design design) => design.SetModel(Value, Text is null ? null : SpiceModel.Parse(Text, Origin ?? ""));
}
