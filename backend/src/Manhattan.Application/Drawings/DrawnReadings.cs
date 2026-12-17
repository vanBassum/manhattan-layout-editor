using Manhattan.Application.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>What a measurement writes in the schematic, apart from the currents on the wires.</summary>
/// <param name="Powers">By part.</param>
/// <param name="HasDirection">Whether an arrow can say which way a current goes. That of a small signal goes back and forth.</param>
internal sealed record DrawnReadings(
    IReadOnlyList<(string Net, double Volts)> Nets, IReadOnlyList<(string Part, double Watts)> Powers, bool HasDirection)
{
    public static DrawnReadings Of(OperatingPointReadings readings) => new(
        [.. readings.Nets.Select(net => (net.Net, net.Volts))],
        [
            .. readings.Transistors.Select(transistor => (transistor.Reference, transistor.Watts)),
            .. readings.Diodes.Select(diode => (diode.Reference, diode.Watts)),
        ],
        HasDirection: true);

    /// <summary>The amplitudes of a small signal.</summary>
    public static DrawnReadings Of(IReadOnlyList<MeasuredThing> things) => new(
        [.. from thing in things where thing.Group == ReadingGroup.Nets from reading in thing.Readings select (thing.Name, reading.Value ?? 0)],
        [],
        HasDirection: false);
}
