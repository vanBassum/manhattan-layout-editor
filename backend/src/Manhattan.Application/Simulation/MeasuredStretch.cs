using System.ComponentModel;
using System.Numerics;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What was measured of a stretch of wire without a branch. Of a small signal those are amplitudes.</summary>
public sealed record MeasuredStretch(
    [property: Description("Null for a wire that connects nothing.")] string? Net,
    [property: Description("The references of the parts with a pin on it.")] IReadOnlyList<string> Parts,
    double? Volts,
    [property: Description("Never below 0. Null when the schematic does not tell how the current divides.")] double? Amps,
    [property: Description("The name of the reading that is the same current, such as \"I(R1)\". Its sign can differ. Null when there is none.")] string? CurrentReading,
    [property: Description("In degrees, of a small signal. Null at rest and without a signal.")] double? VoltsPhase = null,
    [property: Description("In degrees, of the current into the part of currentInto. Null when there is no such part.")] double? AmpsPhase = null,
    [property: Description("The part that the phase of the current counts towards. The other way around it differs 180°.")] string? CurrentInto = null)
{
    /// <summary>In the order of the stretches.</summary>
    /// <param name="signalsInto">The small signals that flow into the parts, by pin. Null for a circuit at rest.</param>
    internal static IReadOnlyList<MeasuredStretch> Of(
        Design design,
        Circuit circuit,
        IReadOnlyList<MeasuredThing> things,
        IReadOnlyList<WireStretch> stretches,
        IReadOnlyDictionary<PinId, Complex>? signalsInto = null)
    {
        var connectivity = design.Connect();
        var volts = things.Where(thing => thing.Group == ReadingGroup.Nets).ToDictionary(net => net.Name, net => net.Readings[0]);
        var currents = things.SelectMany(thing => thing.Readings).Where(reading => reading.Unit == "A").Select(reading => reading.Name).ToHashSet();
        var partsAt = design.Parts.Values.SelectMany(part => part.PinEnds.Select(pin => (pin.End, part.Reference)))
            .ToLookup(pin => pin.End, pin => pin.Reference);
        return
        [
            .. from stretch in stretches
               let net = connectivity.NetOf(stretch.Pieces[0])
               let measured = net is null ? null : volts.GetValueOrDefault(net)

               // A pin with nothing else on it has the current of the wire that ends there.
               let end = signalsInto is not null && stretch is { Current.Amps: > 0, Series: [var first, ..] } ? first : (PinId?)null
               select new MeasuredStretch(
                   net,
                   [.. stretch.Pieces.SelectMany(piece => partsAt[piece.Start].Concat(partsAt[piece.End])).Distinct()],
                   measured?.Value,
                   stretch.Current is { } current ? OperatingPointReadings.Short(current.Amps) : null,
                   stretch.Series.Select(pin => ReadingAt(circuit, pin)).FirstOrDefault(name => name is not null && currents.Contains(name)),
                   measured?.Phase,
                   end is { } pin ? OperatingPointReadings.Short(AcCurrents.DegreesOf(signalsInto!.GetValueOrDefault(pin))) : null,
                   end?.Part),
        ];
    }

    /// <summary>The reading of the current at a pin. An emitter has none, and at a wiper two halves meet.</summary>
    private static string? ReadingAt(Circuit circuit, PinId pin)
    {
        var names = circuit.Elements.Select(element => element switch
        {
            Resistor resistor when resistor.From.Pin == pin || resistor.To.Pin == pin => $"I({resistor.Name})",
            Capacitor capacitor when capacitor.From.Pin == pin || capacitor.To.Pin == pin => $"I({capacitor.Name})",
            Inductor inductor when inductor.From.Pin == pin || inductor.To.Pin == pin => $"I({inductor.Name})",
            Diode diode when diode.Anode.Pin == pin || diode.Cathode.Pin == pin => $"I({diode.Name})",
            CurrentSource source when source.From.Pin == pin || source.To.Pin == pin => $"I({source.Name})",
            Transistor transistor when transistor.Collector.Pin == pin => $"Ic({transistor.Name})",
            Transistor transistor when transistor.Base.Pin == pin => $"Ib({transistor.Name})",
            _ => null,
        }).OfType<string>().ToList();
        return names.Count == 1 ? names[0] : null;
    }
}
