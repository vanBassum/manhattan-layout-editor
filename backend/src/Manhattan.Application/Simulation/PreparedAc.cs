using System.Globalization;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A measurement of small signals that can be done: nothing is missing, and somebody chose where the signal comes in.</summary>
public sealed record PreparedAc
{
    internal int Version { get; }

    internal Design Design { get; }

    internal AcSetup Setup { get; }

    internal Excitation Excitation { get; }

    internal IReadOnlyList<AcChannel> Channels { get; }

    internal string Inputs { get; }

    private PreparedAc(int version, Design design, AcSetup setup, Excitation excitation, IReadOnlyList<AcChannel> channels, string inputs) =>
        (Version, Design, Setup, Excitation, Channels, Inputs) = (version, design, setup, excitation, channels, inputs);

    /// <summary>Refused when it cannot be measured.</summary>
    internal static PreparedAc Of(int version, Design design)
    {
        var setup = AcSuggestion.SetupOf(design);
        setup.Check(design);
        if (setup.Excitation is not { } excitation)
        {
            throw new DomainException(WithoutExcitation(design));
        }

        // The values of a parameter do not change what is missing: where they could, they are refused before.
        var first = new Circuit(setup.Over(design).First());
        if (first.Gaps.Count > 0)
        {
            throw new DomainException($"Nothing was measured. {string.Join(' ', first.Gaps.Select(gap => gap.Message))}");
        }

        if (!first.Supplies.IsEmpty)
        {
            throw new DomainException("The supplies on the bench are only measured at rest for now, not over small signals.");
        }

        var readings = AcReadings.AvailableIn(first);
        var channels = AcSuggestion.ChannelsOf(design, setup, readings);
        return ProblemIn(channels, readings) is { } problem
            ? throw new DomainException(problem)
            : new(version, design, setup, excitation, channels, InputsOf(first, setup));
    }

    /// <summary>The design and the place of the frequency of one point of a result of this measurement.</summary>
    internal (Design Design, int Frequency) At(AcPoint point)
    {
        if (point.Inputs != Inputs)
        {
            throw new DomainException("The circuit or the settings changed since this frequency was measured. Run the measurement again.");
        }

        var frequency = Setup.Frequencies.Values.Index().Where(hertz => hertz.Item == point.Hertz).Select(hertz => (int?)hertz.Index).FirstOrDefault()
            ?? throw new DomainException("The measurement has no such frequency.");
        return (Setup.At(Design, point.Trace), frequency);
    }

    internal static string InputsOf(Circuit first, AcSetup setup) => CircuitInputs.CodeOf(
        first,
        [
            string.Create(CultureInfo.InvariantCulture, $"{setup.Frequencies}"),
            string.Create(CultureInfo.InvariantCulture, $"{setup.Excitation}"),
            $"{setup.ActiveTraces}",
        ]);

    internal static string WithoutExcitation(Design design)
    {
        var choices = Excitation.ChoicesIn(design).Select(choice => choice.Subject).ToList();
        return "Choose where the signal comes in. "
            + (choices.Count > 0 ? $"There are {string.Join(", ", choices)}." : "Put a source on the input first, such as 0 V.");
    }

    /// <summary>Why these cannot be looked at. Null when they can.</summary>
    internal static string? ProblemIn(IReadOnlyList<AcChannel> channels, IReadOnlyList<AvailableReading> readings)
    {
        if (AvailableReading.NameProblemIn(readings) is { } twice)
        {
            return twice;
        }

        var units = readings.ToDictionary(reading => reading.Name, reading => reading.Unit);
        if (channels.SelectMany(channel => new[] { channel.Reading, channel.Reference }).OfType<string>()
            .FirstOrDefault(name => !units.ContainsKey(name)) is { } unknown)
        {
            return $"There is no reading \"{unknown}\". There are {string.Join(", ", units.Keys)}.";
        }

        return channels.FirstOrDefault(channel => channel.Quantity == AcQuantity.Gain && units[channel.Reading] != units[channel.Reference!]) is { } wrong
            ? $"{wrong.Reading} / {wrong.Reference} has no gain in dB: it is in {units[wrong.Reading]}/{units[wrong.Reference!]}. Look at its magnitude."
            : null;
    }
}
