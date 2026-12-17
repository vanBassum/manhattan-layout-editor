using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What was measured of a stretch of wire without a branch.</summary>
public sealed record MeasuredStretch(
    [property: Description("Null for a wire that connects nothing.")] string? Net,
    [property: Description("The references of the parts with a pin on it.")] IReadOnlyList<string> Parts,
    double? Volts,
    [property: Description("Never below 0. Null when the schematic does not tell how the current divides.")] double? Amps)
{
    /// <summary>In the order of the stretches.</summary>
    internal static IReadOnlyList<MeasuredStretch> Of(Design design, OperatingPointReadings readings, IReadOnlyList<WireStretch> stretches)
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
                   stretch.Current is { } current ? OperatingPointReadings.Short(current.Amps) : null),
        ];
    }
}
