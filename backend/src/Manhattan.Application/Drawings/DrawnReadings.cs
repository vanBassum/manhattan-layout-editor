using Manhattan.Application.Simulation;

namespace Manhattan.Application.Drawings;

/// <summary>What a measurement writes in the schematic, apart from the currents on the wires.</summary>
/// <param name="Off">The transistors that do nothing.</param>
/// <param name="Powers">By part.</param>
/// <param name="HasDirection">Whether an arrow can say which way a current goes. That of a small signal goes back and forth.</param>
internal sealed record DrawnReadings(
    IReadOnlyList<(string Net, double Volts)> Nets, IReadOnlySet<string> Off, IReadOnlyList<(string Part, double Watts)> Powers, bool HasDirection)
{
    public static DrawnReadings Of(OperatingPointReadings readings) => new(
        [.. readings.Nets.Select(net => (net.Net, net.Volts))],
        OffIn(readings),
        [
            .. readings.Transistors.Select(transistor => (transistor.Reference, transistor.Watts)),
            .. readings.Diodes.Select(diode => (diode.Reference, diode.Watts)),
        ],
        HasDirection: true);

    /// <summary>The amplitudes of a small signal.</summary>
    /// <param name="atRest">What it is around: a transistor that is off there does nothing with a signal.</param>
    public static DrawnReadings Of(IReadOnlyList<MeasuredThing> things, OperatingPointReadings atRest) => new(
        [.. from thing in things where thing.Group == ReadingGroup.Nets from reading in thing.Readings select (thing.Name, reading.Value ?? 0)],
        OffIn(atRest),
        [],
        HasDirection: false);

    private static HashSet<string> OffIn(OperatingPointReadings readings) =>
        [.. readings.Transistors.Where(transistor => transistor.State == TransistorState.Off).Select(transistor => transistor.Reference)];
}
