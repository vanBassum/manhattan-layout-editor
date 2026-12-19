using System.ComponentModel;
using Manhattan.Application.Designs;
using Manhattan.Application.Edits;
using Manhattan.Application.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A measurement of the operating point, with everything that is needed to do it again.</summary>
public sealed record OperatingPointView(
    [property: Description("valid: the readings can be used. notMeasured: something is missing first. invalid: the simulator gave no answer, "
        + "or a wrong one. Without valid there are no readings.")]
    MeasurementStatus Status,
    int Version,
    [property: Description("What was different from that version for this measurement only.")] IReadOnlyList<CircuitEdit> Temporary,
    [property: Description("What has to be known or done first.")] IReadOnlyList<CircuitGap> Missing,
    [property: Description("Why it is invalid.")] string? Problem,
    [property: Description("Of all parts, in °C.")] double Temperature,
    IReadOnlyList<TrimmerSetting> Trimmers,
    OperatingPointReadings? Readings,
    MeasurementMethod? Method,
    [property: Description("What the parts can take, as their datasheets say. It has nothing to do with whether the measurement is valid. "
        + "Null without readings.")]
    LimitSummary? Limits);

public enum MeasurementStatus
{
    Valid,
    NotMeasured,
    Invalid,
}

/// <param name="Bench">What it was measured with, the temporary changes included.</param>
/// <param name="Things">The readings once more, each with a name. Empty when there are none.</param>
/// <param name="Stretches">Every stretch of wire without a branch. Empty when there are no readings.</param>
/// <param name="Checks">Every limit that is known, next to what the part has. Empty when there are no readings.</param>
/// <param name="Drawing">The schematic, with what was measured in it.</param>
public sealed record DrawnOperatingPoint(
    OperatingPointView Measurement,
    BenchView Bench,
    IReadOnlyList<MeasuredThing> Things,
    IReadOnlyList<MeasuredStretch> Stretches,
    IReadOnlyList<LimitCheck> Checks,
    DrawingView Drawing);

public sealed record TrimmerSetting(
    string Reference, [property: Description("How far the wiper is from pin 1.")] double Percent);

/// <param name="Balance">The net on which the currents add up the least well. The answer is only valid when the rest is allowed.</param>
public sealed record MeasurementMethod(string Simulator, Tolerances Tolerances, CurrentBalance Balance);

/// <summary>Everything in V, A and W, measured from ground.</summary>
public sealed record OperatingPointReadings(
    IReadOnlyList<NetReading> Nets,
    IReadOnlyList<SourceReading> Sources,
    IReadOnlyList<TransistorReading> Transistors,
    IReadOnlyList<DiodeReading> Diodes,
    [property: Description("Each half of a trimmer is one, with its pins in the name.")] IReadOnlyList<ResistorReading> Resistors,
    IReadOnlyList<CapacitorReading> Capacitors,
    IReadOnlyList<InductorReading> Inductors,
    IReadOnlyList<CurrentSourceReading> CurrentSources,
    [property: Description("The supplies on the bench.")] IReadOnlyList<SupplyReading> Supplies,
    [property: Description("The meters on the bench.")] IReadOnlyList<MeterReading> Meters)
{
    internal static OperatingPointReadings Of(Circuit circuit, Solution solution)
    {
        double Between(Terminal from, Terminal to) => solution.Volts[from.Net] - solution.Volts[to.Net];
        return new(
            [.. circuit.Nets.Select(net => new NetReading(net, Short(solution.Volts[net])))],
            [
                .. from source in circuit.Sources
                   let amps = solution.SourceAmps[source.Net]
                   select new SourceReading(source.Net, source.Volts, Short(amps), Short(source.Volts * amps)),
            ],
            [
                .. circuit.Elements.OfType<Transistor>().Select(transistor => TransistorReading.Of(
                    transistor,
                    solution.TransistorAmps[transistor.Name],
                    vbe: Between(transistor.Base, transistor.Emitter),
                    vce: Between(transistor.Collector, transistor.Emitter))),
            ],
            [
                .. from diode in circuit.Elements.OfType<Diode>()
                   let volts = Between(diode.Anode, diode.Cathode)
                   let amps = solution.DiodeAmps[diode.Name]
                   select new DiodeReading(diode.Name, Short(volts), Short(amps), Short(volts * amps)),
            ],
            [
                .. from resistor in circuit.Elements.OfType<Resistor>()
                   let volts = Between(resistor.From, resistor.To)
                   select new ResistorReading(
                       resistor.Name, Short(volts), Short(volts / resistor.Ohms), Short(volts * volts / resistor.Ohms)),
            ],
            [
                .. circuit.Elements.OfType<Capacitor>()
                    .Select(capacitor => new CapacitorReading(
                        capacitor.Name,
                        Short(Between(capacitor.From, capacitor.To)),
                        solution.CapacitorAmps is { } amps ? Short(amps[capacitor.Name]) : null)),
            ],
            [
                .. circuit.Elements.OfType<Inductor>().Select(inductor => new InductorReading(
                    inductor.Name, Short(Between(inductor.From, inductor.To)), Short(solution.InductorAmps[inductor.Name]))),
            ],
            [
                .. from source in circuit.Elements.OfType<CurrentSource>()
                   let volts = Between(source.To, source.From)
                   select new CurrentSourceReading(source.Name, Short(volts), source.Amps, Short(volts * source.Amps)),
            ],
            [
                .. from supply in circuit.Supplies
                   let volts = solution.Volts[supply.Positive] - solution.Volts[supply.Negative]
                   let amps = solution.SupplyAmps[supply.Name]
                   select new SupplyReading(supply.Name, supply.Kind, Short(volts), Short(amps), Short(volts * amps)),
            ],
            [
                .. from meter in circuit.Meters
                   select new MeterReading(
                       meter.Name,
                       solution.Volts.TryGetValue(meter.Positive, out var positive)
                           && solution.Volts.TryGetValue(meter.Negative, out var negative)
                           ? Short(positive - negative)
                           : null),
            ]);
    }

    /// <summary>Seven digits: more than any model is worth, and enough to calculate on with.</summary>
    internal static double Short(double value)
    {
        const int digits = 7;
        if (value == 0)
        {
            return 0;
        }

        var scale = Math.Pow(10, digits - 1 - Math.Floor(Math.Log10(Math.Abs(value))));
        return double.IsFinite(scale) ? Math.Round(value * scale) / scale : 0;
    }
}

public sealed record NetReading(string Net, double Volts);

public sealed record SourceReading(
    string Net, double Volts, [property: Description("What it delivers; below 0 it takes current.")] double Amps, double Watts);

public sealed record TransistorReading(
    string Reference,
    [property: Description("Into the collector; below 0 for a PNP.")] double CollectorAmps,
    [property: Description("Into the base.")] double BaseAmps,
    double BaseEmitterVolts,
    double CollectorEmitterVolts,
    [property: Description("The collector current as a multiple of the base current; null with less than 1 µA through the collector, as that is leakage.")] double? CurrentGain,
    double Watts)
{
    /// <summary>Below this a ratio of two currents is one of leakage and rounding.</summary>
    private const double LeakageAmps = 1e-6;

    internal static TransistorReading Of(Transistor transistor, TransistorAmps amps, double vbe, double vce) => new(
        transistor.Name,
        OperatingPointReadings.Short(amps.Collector),
        OperatingPointReadings.Short(amps.Base),
        OperatingPointReadings.Short(vbe),
        OperatingPointReadings.Short(vce),
        GainOf(amps.Collector, amps.Base) is { } gain ? OperatingPointReadings.Short(gain) : null,
        OperatingPointReadings.Short((vce * amps.Collector) + (vbe * amps.Base)));

    internal static double? GainOf(double collectorAmps, double baseAmps) =>
        Math.Abs(collectorAmps) < LeakageAmps || baseAmps == 0 ? null : collectorAmps / baseAmps;
}

public sealed record DiodeReading(
    string Reference, [property: Description("From anode to cathode.")] double Volts, double Amps, double Watts);

public sealed record ResistorReading(
    string Name, [property: Description("From its first pin to its second.")] double Volts, double Amps, double Watts);

public sealed record CapacitorReading(
    string Reference,
    [property: Description("From its first pin to its second.")] double Volts,
    [property: Description("From its first pin to its second. Null at rest: nothing flows through it then.")] double? Amps = null);

public sealed record InductorReading(
    string Reference,
    [property: Description("From its first pin to its second.")] double Volts,
    [property: Description("From its first pin to its second.")] double Amps);

public sealed record SupplyReading(
    string Name,
    SupplyKind Kind,
    [property: Description("From its negative end to its positive one.")] double Volts,
    [property: Description("What it delivers out of its positive end; below 0 it takes current.")] double Amps,
    [property: Description("What it delivers.")] double Watts);

/// <param name="Volts">Null when an end is on a net without parts.</param>
public sealed record MeterReading(
    string Name,
    [property: Description("From its negative end to its positive one. Null when an end is on a net without parts.")] double? Volts);

public sealed record CurrentSourceReading(
    string Reference,
    [property: Description("What it needs to drive its current: from the pin it takes it in to the one it drives it out of.")] double Volts,
    double Amps,
    [property: Description("What it delivers.")] double Watts);
