using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>What a measurement writes in the schematic, apart from the currents on the wires.</summary>
/// <param name="Powers">By part.</param>
/// <param name="CurrentTexts">What to write at the current of each stretch of wire, by its place. Null for the current itself.</param>
/// <param name="HasDirection">Whether an arrow can say which way a current goes. That of a small signal goes back and forth.</param>
internal sealed record DrawnReadings(
    IReadOnlyList<(string Net, string Volts)> Nets,
    IReadOnlyList<(string Part, string Watts)> Powers,
    bool HasDirection,
    IReadOnlyList<string>? CurrentTexts = null)
{
    public static DrawnReadings Of(OperatingPointReadings readings) => new(
        [.. readings.Nets.Select(net => (net.Net, Quantity.Text(net.Volts, "V")))],
        [
            .. readings.Transistors.Select(transistor => (transistor.Reference, Quantity.Text(transistor.Watts, "W"))),
            .. readings.Diodes.Select(diode => (diode.Reference, Quantity.Text(diode.Watts, "W"))),
        ],
        HasDirection: true);

    /// <summary>The amplitudes of a small signal.</summary>
    public static DrawnReadings Of(IReadOnlyList<MeasuredThing> things) => new(
        [.. from thing in things where thing.Group == ReadingGroup.Nets from reading in thing.Readings select (thing.Name, Quantity.Text(reading.Value ?? 0, "V"))],
        [],
        HasDirection: false);
}
