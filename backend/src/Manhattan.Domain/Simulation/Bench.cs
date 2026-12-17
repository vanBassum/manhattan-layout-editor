using System.Collections.Immutable;
using System.Globalization;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// What the circuit is measured with: the voltages on it, how its trimmers are set, how warm it is, and how its
/// semiconductors behave. It belongs to the design, so a version says everything about a measurement.
/// </summary>
public sealed record Bench
{
    public const double DefaultTemperature = 25;

    private const int MaxChannels = 8;
    private const double MinTemperature = -55;
    private const double MaxTemperature = 175;

    public static Bench Empty { get; } = new();

    /// <summary>The direct voltage between a net and ground, by the name of the net.</summary>
    public ImmutableSortedDictionary<string, double> Sources { get; private init; } =
        ImmutableSortedDictionary.Create<string, double>(NaturalOrder.Comparer);

    /// <summary>How far the wiper of a trimmer is from its first pin, in percent, by reference.</summary>
    public ImmutableSortedDictionary<string, double> Trimmers { get; private init; } =
        ImmutableSortedDictionary.Create<string, double>(NaturalOrder.Comparer);

    /// <summary>Of all parts, in °C.</summary>
    public double Temperature { get; private init; } = DefaultTemperature;

    /// <summary>By the value of the parts that behave like it, such as "BC546", whatever its case.</summary>
    public ImmutableSortedDictionary<string, SpiceModel> Models { get; private init; } =
        ImmutableSortedDictionary.Create<string, SpiceModel>(StringComparer.OrdinalIgnoreCase);

    /// <summary>How the parameter sweep is set. Null when nobody set it.</summary>
    public Sweep? Sweep { get; private init; }

    /// <summary>What to look at in a graph. Null when nobody chose; without any there is nothing to see.</summary>
    public ImmutableArray<Channel>? Channels { get; private init; }

    private Bench()
    {
    }

    /// <param name="volts">Null takes the source away.</param>
    public Bench WithSource(string net, double? volts) => volts switch
    {
        null => this with { Sources = Sources.Remove(net) },
        { } value when double.IsFinite(value) => this with { Sources = Sources.SetItem(net, value) },
        _ => throw new DomainException($"The source on {net} needs a voltage."),
    };

    /// <param name="percent">Null when it is not known.</param>
    public Bench WithTrimmer(string reference, double? percent) => percent switch
    {
        null => this with { Trimmers = Trimmers.Remove(reference) },
        >= 0 and <= 100 => this with { Trimmers = Trimmers.SetItem(reference, percent.Value) },
        _ => throw new DomainException($"The position of {reference} is from 0 to 100%, not {Text(percent.Value)}%."),
    };

    public Bench WithTemperature(double celsius) => celsius is >= MinTemperature and <= MaxTemperature
        ? this with { Temperature = celsius }
        : throw new DomainException(
            $"The temperature is from {Text(MinTemperature)} to {Text(MaxTemperature)} °C, not {Text(celsius)} °C.");

    /// <param name="value">The value of the parts it is for.</param>
    /// <param name="model">Null takes the model away.</param>
    public Bench WithModel(string value, SpiceModel? model)
    {
        value = value.Trim();
        if (value.Length == 0)
        {
            throw new DomainException("A model is for parts with a value, such as \"BC546\".");
        }

        // Removed first, as the new value can differ in case.
        var others = Models.Remove(value);
        return this with { Models = model is null ? others : others.Add(value, model) };
    }

    public Bench WithSweep(Sweep? sweep) => this with { Sweep = sweep };

    /// <param name="channels">Null when nobody chose.</param>
    public Bench WithChannels(IReadOnlyCollection<Channel>? channels)
    {
        if (channels?.Count > MaxChannels)
        {
            throw new DomainException($"There are at most {MaxChannels} channels.");
        }

        if (channels?.Any(channel => string.IsNullOrWhiteSpace(channel.Reading)) == true)
        {
            throw new DomainException("A channel needs a reading, such as \"Ic(Q2)\".");
        }

        return this with { Channels = channels is null ? null : [.. channels] };
    }

    internal Bench RenamePart(string reference, string newReference) => this with
    {
        Trimmers = Trimmers.TryGetValue(reference, out var percent)
            ? Trimmers.Remove(reference).Add(newReference, percent)
            : Trimmers,
        Sweep = Sweep?.RenamePart(reference, newReference),
        Channels = Channels is { } channels ? [.. channels.Select(channel => channel.RenamePart(reference, newReference))] : null,
    };

    internal Bench WhereTrimmers(Func<string, bool> keep) => Trimmers.Keys.All(keep)
        ? this
        : this with { Trimmers = Trimmers.RemoveRange(Trimmers.Keys.Where(reference => !keep(reference))) };

    private static string Text(double value) => value.ToString(CultureInfo.InvariantCulture);
}
