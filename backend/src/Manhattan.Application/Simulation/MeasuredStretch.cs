using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What was measured of a stretch of wire without a branch.</summary>
public sealed record MeasuredStretch(
    [property: Description("Null for a wire that connects nothing.")] string? Net,
    [property: Description("The references of the parts with a pin on it.")] IReadOnlyList<string> Parts,
    double? Volts,
    [property: Description("Never below 0. Null when the schematic does not tell how the current divides.")] double? Amps,
    [property: Description("The name of the reading that is the same current, such as \"I(R1)\". Its sign can differ. Null when there is none.")] string? CurrentReading)
{
    /// <summary>In the order of the stretches.</summary>
    internal static IReadOnlyList<MeasuredStretch> Of(Design design, Circuit circuit, OperatingPointReadings readings, IReadOnlyList<WireStretch> stretches)
    {
        var connectivity = design.Connect();
        var volts = readings.Nets.ToDictionary(net => net.Net, net => net.Volts);
        var partsAt = design.Parts.Values.SelectMany(part => part.PinEnds.Select(pin => (pin.End, part.Reference)))
            .ToLookup(pin => pin.End, pin => pin.Reference);
        return
        [
            .. from stretch in stretches
               let net = connectivity.NetOf(stretch.Pieces[0])
               select new MeasuredStretch(
                   net,
                   [.. stretch.Pieces.SelectMany(piece => partsAt[piece.Start].Concat(partsAt[piece.End])).Distinct()],
                   net is not null && volts.TryGetValue(net, out var measured) ? measured : null,
                   stretch.Current is { } current ? OperatingPointReadings.Short(current.Amps) : null,
                   stretch.Series.Select(pin => ReadingAt(circuit, pin)).FirstOrDefault(name => name is not null)),
        ];
    }

    /// <summary>The reading of the current at a pin. An emitter has none, and at a wiper two halves meet.</summary>
    private static string? ReadingAt(Circuit circuit, PinId pin)
    {
        var names = circuit.Elements.Select(element => element switch
        {
            Resistor resistor when resistor.From.Pin == pin || resistor.To.Pin == pin => $"I({resistor.Name})",
            Diode diode when diode.Anode.Pin == pin || diode.Cathode.Pin == pin => $"I({diode.Name})",
            CurrentSource source when source.From.Pin == pin || source.To.Pin == pin => $"I({source.Name})",
            Transistor transistor when transistor.Collector.Pin == pin => $"Ic({transistor.Name})",
            Transistor transistor when transistor.Base.Pin == pin => $"Ib({transistor.Name})",
            _ => null,
        }).OfType<string>().ToList();
        return names.Count == 1 ? names[0] : null;
    }
}
