using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Something that an analysis can tell, and that can be a channel.</summary>
public sealed record AvailableReading(ReadingGroup Group, string Name, string Label, string Unit)
{
    /// <summary>The same as what is measured has, so it is measured of a circuit without any voltage or current.</summary>
    internal static IReadOnlyList<AvailableReading> Of(Circuit circuit)
    {
        var nothing = new Solution(
            "",
            circuit.Nets.Append(Circuit.Ground).ToDictionary(net => net, _ => 0.0),
            circuit.Sources.ToDictionary(source => source.Net, _ => 0.0),
            circuit.Elements.OfType<Diode>().ToDictionary(diode => diode.Name, _ => 0.0),
            circuit.Elements.OfType<Transistor>().ToDictionary(transistor => transistor.Name, _ => new TransistorAmps(0, 0, 0)),
            circuit.Elements.OfType<Inductor>().ToDictionary(inductor => inductor.Name, _ => 0.0));
        return
        [
            .. from thing in MeasuredThing.Of(OperatingPointReadings.Of(circuit, nothing))
               from reading in thing.Readings
               where reading.Text is null
               select new AvailableReading(thing.Group, reading.Name, reading.Label, reading.Unit),
        ];
    }

    /// <summary>What to look at as long as nobody chose: what amplifies, or else where no source is.</summary>
    internal static IReadOnlyList<Channel> Suggest(Design design, IReadOnlyList<AvailableReading> readings)
    {
        var currents = readings.Where(reading => reading is { Group: ReadingGroup.Transistors, Label: "Ic" });
        var voltages = readings.Where(reading => reading.Group == ReadingGroup.Nets && !design.Bench.Sources.ContainsKey(reading.Name));
        return
        [
            .. currents.Select(reading => new Channel(reading.Name, IsAbsolute: true))
                .Concat(voltages.Select(reading => new Channel(reading.Name))).Take(2),
        ];
    }
}
