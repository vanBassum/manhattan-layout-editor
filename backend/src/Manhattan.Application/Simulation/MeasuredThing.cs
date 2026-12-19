namespace Manhattan.Application.Simulation;

/// <summary>What was measured of one thing in the circuit, in the same form for every kind of thing.</summary>
/// <param name="Name">The part or the net. Half a trimmer also has its pins.</param>
/// <param name="Part">The reference of the part; null for a net.</param>
public sealed record MeasuredThing(ReadingGroup Group, string Name, string? Part, string? Net, IReadOnlyList<NamedReading> Readings)
{
    /// <param name="isOverTime">At a moment between others. Then a capacitor has a current, and what stores energy takes power.</param>
    internal static IReadOnlyList<MeasuredThing> Of(OperatingPointReadings readings, bool isOverTime = false) =>
    [
        .. readings.Sources.Select(source => OfNet(ReadingGroup.Sources, source.Net, Current(source.Net, source.Amps), Power(source.Net, source.Watts))),
        .. readings.Transistors.Select(transistor => OfPart(
            ReadingGroup.Transistors,
            transistor.Reference,
            new($"Ic({transistor.Reference})", "Ic", transistor.CollectorAmps, "A"),
            new($"Ib({transistor.Reference})", "Ib", transistor.BaseAmps, "A"),
            new($"Vce({transistor.Reference})", "Vce", transistor.CollectorEmitterVolts, "V"),
            new($"Vbe({transistor.Reference})", "Vbe", transistor.BaseEmitterVolts, "V"),
            new($"β({transistor.Reference})", "β", transistor.CurrentGain, ""),
            Power(transistor.Reference, transistor.Watts))),
        .. readings.Diodes.Select(diode => OfPart(
            ReadingGroup.Diodes,
            diode.Reference,
            Voltage(diode.Reference, diode.Volts), Current(diode.Reference, diode.Amps), Power(diode.Reference, diode.Watts))),
        .. readings.Nets.Select(net => OfNet(ReadingGroup.Nets, net.Net, new NamedReading(net.Net, "Voltage", net.Volts, "V"))),
        .. readings.Resistors.Select(resistor => OfPart(
            ReadingGroup.Resistors,
            resistor.Name,
            Voltage(resistor.Name, resistor.Volts), Current(resistor.Name, resistor.Amps), Power(resistor.Name, resistor.Watts))),
        .. readings.Capacitors.Select(capacitor => OfPart(
            ReadingGroup.Capacitors,
            capacitor.Reference,
            [
                Voltage(capacitor.Reference, capacitor.Volts),
                .. capacitor.Amps is { } amps ? new[] { Current(capacitor.Reference, amps), Power(capacitor.Reference, capacitor.Volts * amps) } : [],
            ])),
        .. readings.Inductors.Select(inductor => OfPart(
            ReadingGroup.Inductors,
            inductor.Reference,
            [
                Voltage(inductor.Reference, inductor.Volts),
                Current(inductor.Reference, inductor.Amps),
                .. isOverTime ? new[] { Power(inductor.Reference, inductor.Volts * inductor.Amps) } : [],
            ])),
        .. readings.CurrentSources.Select(source => OfPart(
            ReadingGroup.CurrentSources,
            source.Reference,
            Voltage(source.Reference, source.Volts), Current(source.Reference, source.Amps), Power(source.Reference, source.Watts))),
        .. readings.Supplies.Select(supply => new MeasuredThing(
            ReadingGroup.Supplies,
            supply.Name,
            null,
            null,
            [Voltage(supply.Name, supply.Volts), Current(supply.Name, supply.Amps), Power(supply.Name, supply.Watts)])),
        .. readings.Meters.Select(meter => new MeasuredThing(
            ReadingGroup.Meters, meter.Name, null, null, [new NamedReading($"V({meter.Name})", "Voltage", meter.Volts, "V")])),
    ];

    internal static MeasuredThing Of(ReadingGroup group, string name, params NamedReading[] readings) =>
        group switch
        {
            ReadingGroup.Sources or ReadingGroup.Nets => OfNet(group, name, readings),
            ReadingGroup.Supplies or ReadingGroup.Meters => new(group, name, null, null, readings),
            _ => OfPart(group, name, readings),
        };

    private static MeasuredThing OfPart(ReadingGroup group, string name, params NamedReading[] readings) =>
        new(group, name, name.Split('.')[0], null, readings);

    private static MeasuredThing OfNet(ReadingGroup group, string net, params NamedReading[] readings) =>
        new(group, net, null, net, readings);

    private static NamedReading Voltage(string of, double volts) => new($"V({of})", "Voltage", volts, "V");

    private static NamedReading Current(string of, double amps) => new($"I({of})", "Current", amps, "A");

    private static NamedReading Power(string of, double watts) => new($"P({of})", "Power", OperatingPointReadings.Short(watts), "W");
}

public enum ReadingGroup
{
    Sources,
    Transistors,
    Diodes,
    Nets,
    Resistors,
    Capacitors,
    Inductors,
    CurrentSources,
    Supplies,
    Meters,
}

/// <param name="Name">The same in every measurement, so that it can be found again: "Ic(Q2)", "I(R12)", or "VOUT" for the voltage of a net.</param>
/// <param name="Label">What it is of the thing, such as "Ic".</param>
/// <param name="Value">Of a small signal the amplitude. Null when there is none now, such as the current gain of a transistor without current.</param>
/// <param name="Phase">In degrees, of a small signal. Null when it has none, and at rest.</param>
public sealed record NamedReading(string Name, string Label, double? Value, string Unit, double? Phase = null);
