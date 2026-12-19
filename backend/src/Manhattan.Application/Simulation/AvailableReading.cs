using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Something that an analysis can tell, and that can be a channel.</summary>
public sealed record AvailableReading(ReadingGroup Group, string Name, string Label, string Unit)
{
    /// <summary>The same as what is measured has, so it is measured of a circuit without any voltage or current.</summary>
    internal static IReadOnlyList<AvailableReading> Of(Circuit circuit) =>
        Of(MeasuredThing.Of(OperatingPointReadings.Of(circuit, Nothing(circuit))));

    internal static IReadOnlyList<AvailableReading> Of(IEnumerable<MeasuredThing> things) =>
    [
        .. from thing in things
           from reading in thing.Readings
           select new AvailableReading(thing.Group, reading.Name, reading.Label, reading.Unit),
    ];

    internal static Solution Nothing(Circuit circuit) => new(
        "",
        circuit.Nets.Append(Circuit.Ground).ToDictionary(net => net, _ => 0.0),
        circuit.Sources.ToDictionary(source => source.Net, _ => 0.0),
        circuit.Supplies.ToDictionary(supply => supply.Name, _ => 0.0),
        circuit.Elements.OfType<Diode>().ToDictionary(diode => diode.Name, _ => 0.0),
        circuit.Elements.OfType<Transistor>().ToDictionary(transistor => transistor.Name, _ => new TransistorAmps(0, 0, 0)),
        circuit.Elements.OfType<Inductor>().ToDictionary(inductor => inductor.Name, _ => 0.0));

    /// <summary>Everything is found by the name of its reading. A net and a part with the same name can both have a current.</summary>
    internal static string? NameProblemIn(IReadOnlyList<AvailableReading> readings) =>
        readings.CountBy(reading => reading.Name).FirstOrDefault(name => name.Value > 1).Key is { } twice
            ? $"There are two readings called \"{twice}\". Give the part or the net another name."
            : null;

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
