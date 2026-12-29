using System.ComponentModel;
using System.Globalization;
using Manhattan.Application.Simulation;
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

[Description("Puts a supply on the bench, or changes the one with this name: a voltage or a current between two terminals, "
    + "in place of drawing it. It is not part of the schematic. Neither end has to be ground; without ground, voltages are "
    + "measured from the negative end of the first supply.")]
public sealed record SetSupply : CircuitEdit
{
    [Description("How it is known on the bench, such as V1 or I1. Not the reference of a part.")]
    public required string Name { get; init; }

    public required SupplyKind Kind { get; init; }

    [Description("In V for a voltage, in A for a current. Does not count with a formula.")]
    public required double Value { get; init; }

    [Description("The name of a terminal. A voltage is this much higher here; a current comes out of the supply here, into the circuit.")]
    public required string Positive { get; init; }

    [Description("The name of a terminal. A current goes out of the circuit here, into the supply.")]
    public required string Negative { get; init; }

    [Description("What the value follows from: a formula with what other instruments are set to, numbers, + - * / and brackets, such as "
        + "\"IC.Current / 10\" or \"V1.Voltage / 10 kΩ\". Its unit has to fit. A supply has only what it keeps, the environment is \"Environment.Temperature\" and a sweeper is \"S1.Value\". "
        + "Only the bench in the viewer works it out; the measure tools need a number. Empty: the value itself.")]
    public string Formula { get; init; } = "";

    private Supply Supply => new(Name, Kind, Value, Positive, Negative, Formula);

    public override Design Apply(Design design) => design.SetSupply(Supply);

    internal override Setting Setting => SupplySetting.Of(Supply);

    internal override Setting SettingIn(Design design) => SupplySetting.Of(design.Bench.Supplies.GetValueOrDefault(Name));
}

[Description("Takes a supply off the bench.")]
public sealed record RemoveSupply : CircuitEdit
{
    public required string Name { get; init; }

    public override Design Apply(Design design) => design.RemoveSupply(Name);

    internal override Setting Setting => SupplySetting.Of(null);

    internal override Setting SettingIn(Design design) => SupplySetting.Of(design.Bench.Supplies.GetValueOrDefault(Name));
}

[Description("Puts a meter on the bench, or changes the one with this name: it measures the direct voltage between two "
    + "terminals, and takes no current. It is not part of the schematic.")]
public sealed record SetMeter : CircuitEdit
{
    [Description("How it is known on the bench, such as M1. Not the reference of a part or the name of a supply.")]
    public required string Name { get; init; }

    [Description("The name of a terminal: the voltage is measured here.")]
    public required string Positive { get; init; }

    [Description("The name of a terminal: the voltage is measured from here.")]
    public required string Negative { get; init; }

    public override Design Apply(Design design) => design.SetMeter(new(Name, Positive, Negative));

    internal override Setting Setting => MeterSetting.Of(new(Name, Positive, Negative));

    internal override Setting SettingIn(Design design) => MeterSetting.Of(design.Bench.Meters.GetValueOrDefault(Name));
}

[Description("Takes a meter off the bench.")]
public sealed record RemoveMeter : CircuitEdit
{
    public required string Name { get; init; }

    public override Design Apply(Design design) => design.RemoveMeter(Name);

    internal override Setting Setting => MeterSetting.Of(null);

    internal override Setting SettingIn(Design design) => MeterSetting.Of(design.Bench.Meters.GetValueOrDefault(Name));
}

[Description("Puts a plotter on the bench, or changes the one with this name: it plots what the supplies and meters read "
    + "against each other. It says what is along the axes; the points are collected in the viewer, one for every run that gives another X or Y.")]
public sealed record SetPlotter : CircuitEdit
{
    [Description("How it is known on the bench, such as P1. Not the reference of a part or the name of another instrument.")]
    public required string Name { get; init; }

    [Description("What is along the horizontal axis: a reading, or a formula with readings, numbers, + - * / and brackets, such as "
        + "\"VCE.Current / IB.Current\". A supply has Voltage, Current and Power, a meter has Voltage, "
        + "the environment is \"Environment.Temperature\" and a sweeper is \"S1.Value\". Empty: not chosen yet.")]
    public string X { get; init; } = "";

    [Description("The same for the vertical axis.")]
    public string Y { get; init; } = "";

    [Description("Whether every factor of ten along the horizontal axis is as long as the next.")]
    public bool IsLogX { get; init; }

    public bool IsLogY { get; init; }

    [Description("What the points are told apart by: a reading or a formula, as for an axis, such as \"VCE.Voltage\". Every value of it "
        + "has a colour of its own. Empty: all points are alike.")]
    public string Series { get; init; } = "";

    private Plotter Plotter => new(Name, X, Y, IsLogX, IsLogY, Series);

    public override Design Apply(Design design) => design.SetPlotter(Plotter);

    internal override Setting Setting => PlotterSetting.Of(Plotter);

    internal override Setting SettingIn(Design design) => PlotterSetting.Of(design.Bench.Plotters.GetValueOrDefault(Name));
}

[Description("Takes a plotter off the bench.")]
public sealed record RemovePlotter : CircuitEdit
{
    public required string Name { get; init; }

    public override Design Apply(Design design) => design.RemovePlotter(Name);

    internal override Setting Setting => PlotterSetting.Of(null);

    internal override Setting SettingIn(Design design) => PlotterSetting.Of(design.Bench.Plotters.GetValueOrDefault(Name));
}

[Description("Puts a sweeper on the bench, or changes the one with this name; there is one at most. When somebody runs the bench in "
    + "the viewer, its value goes from start to end, measured at every step for the plotters. Supplies and the environment follow "
    + "it by a formula, such as \"S1.Value / 10\". To measure a range yourself, use measure_sweep.")]
public sealed record SetSweeper : CircuitEdit
{
    [Description("How it is known on the bench, such as S1. Not the reference of a part or the name of another instrument.")]
    public required string Name { get; init; }

    [Description("What its value is, which gives the unit that it is shown in: V, A, °C or none.")]
    public SweepQuantity Quantity { get; init; } = SweepQuantity.Number;

    [Description("The first value, in V, A, °C or as a number. It is also its value while it does not run.")]
    public required double Start { get; init; }

    [Description("The last value, in V, A or °C.")]
    public required double End { get; init; }

    [Description("How many values, with the start and the end: 2 to 1000. Does not count with a series.")]
    public required int Points { get; init; }

    [Description("Whether each value is the same factor from the one before, instead of the same amount. Start and end are then above 0.")]
    public bool IsLog { get; init; }

    [Description("Goes along the round numbers of this series between the start and the end, which are then above 0: oneTwoFive is "
        + "1, 2, 5, 10 and so on. Null: evenly, in the given points.")]
    public SweepSeries? Series { get; init; }

    [Description("What the start follows from, as for a supply. Empty: the given start.")]
    public string StartFormula { get; init; } = "";

    [Description("The same for the end.")]
    public string EndFormula { get; init; } = "";

    [Description("The same for the points.")]
    public string PointsFormula { get; init; } = "";

    private Sweeper Sweeper => new(Name, Start, End, Points, IsLog, Series, Quantity, StartFormula, EndFormula, PointsFormula);

    public override Design Apply(Design design) => design.SetSweeper(Sweeper);

    internal override Setting Setting => SweeperSetting.Of(Sweeper);

    internal override Setting SettingIn(Design design) => SweeperSetting.Of(design.Bench.Sweepers.GetValueOrDefault(Name));
}

[Description("Takes a sweeper off the bench.")]
public sealed record RemoveSweeper : CircuitEdit
{
    public required string Name { get; init; }

    public override Design Apply(Design design) => design.RemoveSweeper(Name);

    internal override Setting Setting => SweeperSetting.Of(null);

    internal override Setting SettingIn(Design design) => SweeperSetting.Of(design.Bench.Sweepers.GetValueOrDefault(Name));
}

[Description("Gives an instrument on the bench another name. Plotters that read it and formulas that name it go along.")]
public sealed record RenameInstrument : CircuitEdit
{
    [Description("Its name now, such as V1.")]
    public required string Name { get; init; }

    [Description("Not the reference of a part, nor the name of another instrument.")]
    public required string NewName { get; init; }

    public override Design Apply(Design design) => design.RenameInstrument(Name, NewName);

    internal override Setting Setting => new($"called {NewName}");

    internal override Setting SettingIn(Design design) =>
        new(design.Bench.Supplies.ContainsKey(Name) || design.Bench.Meters.ContainsKey(Name)
            || design.Bench.Plotters.ContainsKey(Name) || design.Bench.Sweepers.ContainsKey(Name)
            ? $"called {Name}"
            : "not on the bench");
}

internal static class SweeperSetting
{
    public static Setting Of(Sweeper? sweeper) => new(sweeper is null
        ? "not on the bench"
        : string.Create(
            CultureInfo.InvariantCulture,
            $"{sweeper.Quantity} from {Of(sweeper.StartFormula, sweeper.Start)} to {Of(sweeper.EndFormula, sweeper.End)} {(sweeper.Series is { } series ? $"along {series}" : $"in {Of(sweeper.PointsFormula, sweeper.Points)} points{(sweeper.IsLog ? ", logarithmic" : "")}")}"));

    private static string Of(string formula, double number) =>
        formula.Length > 0 ? formula : number.ToString(CultureInfo.InvariantCulture);
}

internal static class PlotterSetting
{
    public static Setting Of(Plotter? plotter) => plotter is null
        ? new("not on the bench")
        : new($"{Axis(plotter.Y, plotter.IsLogY)} against {Axis(plotter.X, plotter.IsLogX)}{(plotter.Series.Length > 0 ? $", by {plotter.Series}" : "")}");

    private static string Axis(string formula, bool isLog) =>
        (formula.Length > 0 ? formula : "nothing") + (isLog ? " (logarithmic)" : "");
}

internal static class MeterSetting
{
    public static Setting Of(Meter? meter) =>
        new(meter is null ? "not on the bench" : $"+ on {meter.Positive}, − on {meter.Negative}");
}

internal static class SupplySetting
{
    public static Setting Of(Supply? supply) => new(supply switch
    {
        null => "not on the bench",
        { Kind: SupplyKind.Voltage } => $"{ValueOf(supply, "V")}, + on {supply.Positive}, − on {supply.Negative}",
        _ => $"{ValueOf(supply, "A")} from {supply.Negative} to {supply.Positive}",
    });

    private static string ValueOf(Supply supply, string unit) => supply.Formula.Length > 0
        ? $"{supply.Formula} (in {unit})"
        : string.Create(CultureInfo.InvariantCulture, $"{supply.Value} {unit}");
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

[Description("Puts an environment on the bench, or changes how warm it is: that is the temperature of all parts for "
    + "measurements. There is at most one. Without an environment it is 25 °C.")]
public sealed record SetTemperature : CircuitEdit
{
    [Description("From -55 to 175. Null takes the environment off the bench.")]
    public required double? Celsius { get; init; }

    [Description("What the temperature follows from, as for a supply, such as \"S1.Value + 5 °C\"; the given temperature then does "
        + "not count. Empty: the given temperature.")]
    public string Formula { get; init; } = "";

    public override Design Apply(Design design) => design.SetTemperature(Celsius, Formula);

    internal override Setting Setting => Of(Celsius, Formula);

    internal override Setting SettingIn(Design design) => Of(design.Bench.Environment, design.Bench.EnvironmentFormula);

    private static Setting Of(double? celsius, string formula) => new(celsius switch
    {
        null => "no environment",
        _ when formula.Length > 0 => $"{formula} (in °C)",
        { } value => $"{InText(value)} °C",
    });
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

[Description("Says how the parameters change in a sweep, for measure_sweep and the viewer. It changes nothing about the circuit. What to look at is set with set_channels, and what is along the horizontal axis with set_x_axis.")]
public sealed record SetSweep : CircuitEdit
{
    [Description("All of it: what is left out is gone. Null takes the sweep away.")]
    public required SweepData? Sweep { get; init; }

    public override Design Apply(Design design) => design.SetSweep(Sweep?.ToSweep());

    internal override Setting Setting => Of(Sweep?.ToSweep());

    internal override Setting SettingIn(Design design) => Of(design.Bench.Sweep);

    private static Setting Of(Sweep? sweep) => sweep is null
        ? new("no sweep")
        : new(
            sweep.Traces is null ? $"{sweep.X}" : $"{sweep.X}, and {sweep.Traces}",
            $"{sweep.X.Parameter} {sweep.Traces?.Parameter} {sweep.IsEnabled}");
}

[Description("Says what to look at in a graph: at most 8 readings. It changes nothing about the circuit.")]
public sealed record SetChannels : CircuitEdit
{
    [Description("All of them, in order. Null leaves the choice to the viewer.")]
    public required IReadOnlyList<ChannelData>? Channels { get; init; }

    public override Design Apply(Design design) => design.SetChannels(Chosen);

    internal override Setting Setting => Of(Chosen);

    internal override Setting SettingIn(Design design) => Of(design.Bench.Channels);

    private List<Channel>? Chosen => Channels?.Select(channel => channel.ToChannel()).ToList();

    internal static Setting Of(IEnumerable<Channel>? channels) => new(
        channels is null ? "no choice" : string.Join(", ", channels.Select(channel => channel.IsAbsolute ? $"|{channel.Reading}|" : channel.Reading)));
}

[Description("Says what the horizontal axis of a sweep shows: the parameter of the sweep, or a reading that is measured at every point, such as Ic(Q1). Each trace then has the values of its own points along x. It changes nothing about the circuit, and nothing is measured again for it.")]
public sealed record SetXAxis : CircuitEdit
{
    [Description("Null: the parameter of the sweep.")]
    public required ChannelData? X { get; init; }

    public override Design Apply(Design design) => design.SetXAxis(X?.ToChannel());

    internal override Setting Setting => Of(X?.ToChannel());

    internal override Setting SettingIn(Design design) => Of(design.Bench.X);

    private static Setting Of(Channel? x) => x is null ? new("the parameter of the sweep") : SetChannels.Of([x]);
}

[Description("Says how the answer to small signals is measured, for measure_frequency_response and the viewer: the frequencies, where the signal comes in, and a parameter for traces. It changes nothing about the circuit. What to look at is set with set_ac_channels.")]
public sealed record SetAc : CircuitEdit
{
    [Description("All of it: what is left out is gone. Null takes it away.")]
    public required AcData? Ac { get; init; }

    public override Design Apply(Design design) => design.SetAc(Ac?.ToSetup());

    internal override Setting Setting => Of(Ac?.ToSetup());

    internal override Setting SettingIn(Design design) => Of(design.Bench.Ac);

    private static Setting Of(AcSetup? ac) => ac is null
        ? new("no frequencies")
        : new(
            $"{InText(ac.Frequencies.From)} Hz to {InText(ac.Frequencies.To)} Hz, {(ac.Excitation is { } excitation ? $"signal on {excitation.Subject}" : "no signal")}"
            + (ac.ActiveTraces is { } traces ? $", {traces}" : ""),
            $"{ac.Frequencies.Points} {ac.Frequencies.IsLogarithmic} {ac.Excitation?.Kind} {InText(ac.Excitation?.Amplitude ?? 0)} {InText(ac.Excitation?.Phase ?? 0)} "
            + $"{ac.Traces} {ac.Traces?.Parameter} {ac.HasTraces}");
}

[Description("Says how the circuit is measured over the time, for measure_transient and the viewer: the signals on the sources, how long and how closely they are followed, and a parameter for traces. It changes nothing about the circuit: the direct voltages stay those of set_source. What to look at is set with set_transient_channels.")]
public sealed record SetTransient : CircuitEdit
{
    [Description("All of it: what is left out is gone. Null takes it away.")]
    public required TransientData? Transient { get; init; }

    public override Design Apply(Design design) => design.SetTransient(Transient?.ToSetup());

    internal override Setting Setting => Of(Transient?.ToSetup());

    internal override Setting SettingIn(Design design) => Of(design.Bench.Transient);

    private static Setting Of(TransientSetup? transient) => transient is null
        ? new("no signals")
        : new(
            (transient.Signals.IsEmpty ? "no signals" : $"signal on {string.Join(" and ", transient.Signals.Select(signal => signal.Subject))}")
            + (transient.Stop is { } stop ? $", up to {InText(stop)} s" : "")
            + (transient.ActiveTraces is { } traces ? $", {traces}" : ""),
            $"{string.Join(' ', transient.Signals)} {InText(transient.Start)} {transient.MaxStep} {transient.From} {transient.Method} {transient.IsVerified} "
            + $"{transient.Traces} {transient.Traces?.Parameter} {transient.HasTraces}");
}

[Description("Says what to look at over the time: at most 8 readings. It changes nothing about the circuit.")]
public sealed record SetTransientChannels : CircuitEdit
{
    [Description("All of them, in order. Null leaves the choice to the viewer.")]
    public required IReadOnlyList<ChannelData>? Channels { get; init; }

    public override Design Apply(Design design) => design.SetTransientChannels(Chosen);

    internal override Setting Setting => SetChannels.Of(Chosen);

    internal override Setting SettingIn(Design design) => SetChannels.Of(design.Bench.TransientChannels);

    private List<Channel>? Chosen => Channels?.Select(channel => channel.ToChannel()).ToList();
}

[Description("Says which part of a measurement over the time its spectrum is of, for measure_spectrum and the viewer. It changes nothing about the circuit, and nothing about measure_transient. Without it everything is chosen by itself, which is nearly always right.")]
public sealed record SetSpectrum : CircuitEdit
{
    [Description("All of it: what is left out is chosen by itself. Null takes it away.")]
    public required SpectrumData? Spectrum { get; init; }

    public override Design Apply(Design design) => design.SetSpectrum(Spectrum?.ToSetup());

    internal override Setting Setting => Of(Spectrum?.ToSetup());

    internal override Setting SettingIn(Design design) => Of(design.Bench.Spectrum);

    private static Setting Of(SpectrumSetup? spectrum) => new(spectrum is null
        ? "by itself"
        : $"{(spectrum.Periods is { } periods ? $"{periods} periods" : "as many periods as fit")}"
            + (spectrum.EndsAt is { } end ? $", to {InText(end)} s" : "")
            + (spectrum.UpTo is { } top ? $", up to {InText(top)} Hz" : "")
            + (spectrum.Window is { } window ? $", {window}" : ""));
}

[Description("Says what to look at over the frequency: at most 8 readings or ratios. It changes nothing about the circuit.")]
public sealed record SetAcChannels : CircuitEdit
{
    [Description("All of them, in order. Null leaves the choice to the viewer.")]
    public required IReadOnlyList<AcChannelData>? Channels { get; init; }

    public override Design Apply(Design design) => design.SetAcChannels(Chosen);

    internal override Setting Setting => Of(Chosen);

    internal override Setting SettingIn(Design design) => Of(design.Bench.AcChannels);

    private List<AcChannel>? Chosen => Channels?.Select(channel => channel.ToChannel()).ToList();

    private static Setting Of(IEnumerable<AcChannel>? channels) => new(
        channels is null
            ? "no choice"
            : string.Join(", ", channels.Select(channel =>
                $"{channel.Quantity} of {channel.Reading}{(channel.Reference is null ? "" : $" / {channel.Reference}")}")));
}
