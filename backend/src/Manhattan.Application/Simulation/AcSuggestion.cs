using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What to measure as long as nobody set it. Where the signal comes in is never suggested: that has to be chosen.</summary>
internal static class AcSuggestion
{
    private static readonly AcSetup Wide = new(new(1, 1e8, 100), Excitation: null);

    public static AcSetup SetupOf(Design design) => design.Bench.Ac ?? Wide;

    /// <summary>The channels of the design, or else the gain to the last labelled net that has no supply.</summary>
    public static IReadOnlyList<AcChannel> ChannelsOf(Design design, AcSetup setup, IReadOnlyList<AvailableReading> readings)
    {
        if (design.Bench.AcChannels is { } channels)
        {
            return channels;
        }

        var labels = design.Wiring.Labels.Select(label => label.Name).ToHashSet();
        return setup.Excitation is { Kind: ExcitationKind.Voltage } excitation
            && readings.LastOrDefault(reading => reading.Group == ReadingGroup.Nets
                && labels.Contains(reading.Name) && !design.Bench.IsDriven(reading.Name)) is { } output
                ? [new(output.Name, $"{excitation.Subject}.Voltage", AcQuantity.Gain), new(output.Name, $"{excitation.Subject}.Voltage", AcQuantity.Phase)]
                : [];
    }
}
