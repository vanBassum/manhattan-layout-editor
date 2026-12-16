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

    internal override Setting Setting => Of(Volts);

    internal override Setting SettingIn(Design design) =>
        Of(design.Bench.Sources.TryGetValue(Net, out var volts) ? volts : null);

    private static Setting Of(double? volts) => new(volts is { } value ? $"{InText(value)} V" : "no source");
}

[Description("Says how a trimmer is set for measurements.")]
public sealed record SetTrimmer : CircuitEdit
{
    public required string Reference { get; init; }

    [Description("How far the wiper is from pin 1, from 0 to 100: at 0 it is at pin 1. Null when it is not known; nothing can be measured then.")]
    public required double? Percent { get; init; }

    public override Design Apply(Design design) => design.SetTrimmer(Reference, Percent);

    internal override Setting Setting => Of(Percent);

    internal override Setting? SettingIn(Design design) => design.Parts.ContainsKey(Reference)
        ? Of(design.Bench.Trimmers.TryGetValue(Reference, out var percent) ? percent : null)
        : null;

    private static Setting Of(double? percent) => new(percent is { } value ? $"{InText(value)} %" : "not set");
}

[Description("Sets the temperature of all parts for measurements. It is 25 °C when nobody sets it.")]
public sealed record SetTemperature : CircuitEdit
{
    public required double Celsius { get; init; }

    public override Design Apply(Design design) => design.SetTemperature(Celsius);

    internal override Setting Setting => Of(Celsius);

    internal override Setting SettingIn(Design design) => Of(design.Bench.Temperature);

    private static Setting Of(double celsius) => new($"{InText(celsius)} °C");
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

    private SpiceModel? Model => Text is null ? null : SpiceModel.Parse(Text, Origin ?? "");

    public override Design Apply(Design design) => design.SetModel(Value, Model);

    internal override Setting Setting => Of(Model);

    internal override Setting SettingIn(Design design) => Of(design.Bench.Models.GetValueOrDefault(Value.Trim()));

    private static Setting Of(SpiceModel? model) => model is null
        ? new("no model")
        : new(
            $"{model.Name}, {model.Origin}",
            $"{model.Kind} {string.Join(' ', model.Parameters.Select(parameter => $"{parameter.Key}={parameter.Value:R}"))}");
}
