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

    /// <summary>The instruments that drive the circuit between two nets, by name.</summary>
    public ImmutableSortedDictionary<string, Supply> Supplies { get; private init; } =
        ImmutableSortedDictionary.Create<string, Supply>(NaturalOrder.Comparer);

    /// <summary>The instruments that measure a voltage between two nets, by name.</summary>
    public ImmutableSortedDictionary<string, Meter> Meters { get; private init; } =
        ImmutableSortedDictionary.Create<string, Meter>(NaturalOrder.Comparer);

    /// <summary>The instruments that plot what the others read, by name.</summary>
    public ImmutableSortedDictionary<string, Plotter> Plotters { get; private init; } =
        ImmutableSortedDictionary.Create<string, Plotter>(NaturalOrder.Comparer);

    /// <summary>The instruments whose value goes through a range, by name.</summary>
    public ImmutableSortedDictionary<string, Sweeper> Sweepers { get; private init; } =
        ImmutableSortedDictionary.Create<string, Sweeper>(NaturalOrder.Comparer);

    /// <summary>How far the wiper of a trimmer is from its first pin, in percent, by reference.</summary>
    public ImmutableSortedDictionary<string, double> Trimmers { get; private init; } =
        ImmutableSortedDictionary.Create<string, double>(NaturalOrder.Comparer);

    /// <summary>What the environment around the circuit is set to, in °C. Null without an environment. Does not count with a formula.</summary>
    public double? Environment { get; private init; }

    /// <summary>What the temperature of the environment follows from. Empty: it is <see cref="Environment"/> itself.</summary>
    public string EnvironmentFormula { get; private init; } = "";

    /// <summary>Of all parts, in °C.</summary>
    public double Temperature => Environment ?? DefaultTemperature;

    /// <summary>By the value of the parts that behave like it, such as "BC546", whatever its case.</summary>
    public ImmutableSortedDictionary<string, SpiceModel> Models { get; private init; } =
        ImmutableSortedDictionary.Create<string, SpiceModel>(StringComparer.OrdinalIgnoreCase);

    /// <summary>How the parameter sweep is set. Null when nobody set it.</summary>
    public Sweep? Sweep { get; private init; }

    /// <summary>What to look at in a graph. Null when nobody chose; without any there is nothing to see.</summary>
    public ImmutableArray<Channel>? Channels { get; private init; }

    /// <summary>What the horizontal axis of a sweep shows. Null: the parameter of the sweep.</summary>
    public Channel? X { get; private init; }

    /// <summary>How the answer to small signals is measured. Null when nobody set it.</summary>
    public AcSetup? Ac { get; private init; }

    /// <summary>What to look at in a graph over the frequency. Null when nobody chose.</summary>
    public ImmutableArray<AcChannel>? AcChannels { get; private init; }

    /// <summary>How the circuit is measured over the time. Null when nobody set it.</summary>
    public TransientSetup? Transient { get; private init; }

    /// <summary>What to look at in a graph over the time. Null when nobody chose.</summary>
    public ImmutableArray<Channel>? TransientChannels { get; private init; }

    /// <summary>Which part of a measurement over the time its spectrum is of. Null when nobody set it.</summary>
    public SpectrumSetup? Spectrum { get; private init; }

    /// <summary>Of every instrument with a name of its own.</summary>
    public IEnumerable<string> InstrumentNames => [.. Supplies.Keys, .. Meters.Keys, .. Plotters.Keys, .. Sweepers.Keys];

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

    public Bench WithSupply(Supply supply)
    {
        supply.Check();
        return this with { Supplies = Supplies.SetItem(supply.Name, supply) };
    }

    public Bench WithoutSupply(string name) => this with { Supplies = Supplies.Remove(name) };

    public Bench WithMeter(Meter meter)
    {
        meter.Check();
        return this with { Meters = Meters.SetItem(meter.Name, meter) };
    }

    public Bench WithoutMeter(string name) => this with { Meters = Meters.Remove(name) };

    public Bench WithPlotter(Plotter plotter)
    {
        plotter.Check();
        return this with { Plotters = Plotters.SetItem(plotter.Name, plotter) };
    }

    public Bench WithoutPlotter(string name) => this with { Plotters = Plotters.Remove(name) };

    public Bench WithSweeper(Sweeper sweeper)
    {
        sweeper.Check();
        return this with { Sweepers = Sweepers.SetItem(sweeper.Name, sweeper) };
    }

    public Bench WithoutSweeper(string name) => this with { Sweepers = Sweepers.Remove(name) };

    /// <summary>Keeps what the plotters read and the formulas name, when an instrument is called otherwise.</summary>
    internal Bench WithInstrumentRenamedInOthers(string name, string newName) => this with
    {
        Supplies = Supplies.ToImmutableSortedDictionary(
            supply => supply.Key, supply => supply.Value.WithInstrumentRenamed(name, newName), NaturalOrder.Comparer),
        EnvironmentFormula = InstrumentFormula.WithInstrumentRenamed(EnvironmentFormula, name, newName),
        Plotters = Plotters.ToImmutableSortedDictionary(
            plotter => plotter.Key, plotter => plotter.Value.WithInstrumentRenamed(name, newName), NaturalOrder.Comparer),
        Sweepers = Sweepers.ToImmutableSortedDictionary(
            sweeper => sweeper.Key, sweeper => sweeper.Value.WithInstrumentRenamed(name, newName), NaturalOrder.Comparer),
    };

    /// <param name="percent">Null when it is not known.</param>
    public Bench WithTrimmer(string reference, double? percent) => percent switch
    {
        null => this with { Trimmers = Trimmers.Remove(reference) },
        >= 0 and <= 100 => this with { Trimmers = Trimmers.SetItem(reference, percent.Value) },
        _ => throw new DomainException($"The position of {reference} is from 0 to 100%, not {Text(percent.Value)}%."),
    };

    /// <param name="celsius">Null takes the environment away.</param>
    /// <param name="formula">What the temperature follows from. Empty: it is the given one.</param>
    public Bench WithEnvironment(double? celsius, string formula = "")
    {
        InstrumentFormula.Check(formula, "The formula of the environment");
        return celsius switch
        {
            null => this with { Environment = null, EnvironmentFormula = "" },
            >= MinTemperature and <= MaxTemperature => this with { Environment = celsius, EnvironmentFormula = formula },
            _ => throw new DomainException(
                $"The temperature is from {Text(MinTemperature)} to {Text(MaxTemperature)} °C, not {Text(celsius.Value)} °C."),
        };
    }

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

    public Bench WithAc(AcSetup? ac) => this with { Ac = ac };

    public Bench WithTransient(TransientSetup? transient) => this with { Transient = transient };

    public Bench WithSpectrum(SpectrumSetup? spectrum)
    {
        spectrum?.Check();
        return this with { Spectrum = spectrum };
    }

    /// <param name="channels">Null when nobody chose.</param>
    public Bench WithChannels(IReadOnlyCollection<Channel>? channels)
    {
        RequireReadings(channels?.Select(channel => channel.Reading).ToList() ?? []);
        return this with { Channels = channels is null ? null : [.. channels] };
    }

    /// <param name="x">Null: the parameter of the sweep.</param>
    public Bench WithX(Channel? x)
    {
        RequireReadings(x is null ? [] : [x.Reading]);
        return this with { X = x };
    }

    /// <inheritdoc cref="WithChannels"/>
    public Bench WithTransientChannels(IReadOnlyCollection<Channel>? channels)
    {
        RequireReadings(channels?.Select(channel => channel.Reading).ToList() ?? []);
        return this with { TransientChannels = channels is null ? null : [.. channels] };
    }

    /// <param name="channels">Null when nobody chose.</param>
    public Bench WithAcChannels(IReadOnlyCollection<AcChannel>? channels)
    {
        RequireReadings(channels?.Select(channel => channel.Reading).ToList() ?? []);
        if (channels?.FirstOrDefault(channel => channel is { Quantity: AcQuantity.Gain, Reference: null }) is { } loose)
        {
            throw new DomainException($"The gain of {loose.Reading} needs a reference: the reading that it is divided by.");
        }

        return this with { AcChannels = channels is null ? null : [.. channels] };
    }

    private static void RequireReadings(List<string> readings)
    {
        if (readings.Count > MaxChannels)
        {
            throw new DomainException($"There are at most {MaxChannels} channels.");
        }

        if (readings.Exists(string.IsNullOrWhiteSpace))
        {
            throw new DomainException("A channel needs a reading, such as \"Ic(Q2)\".");
        }
    }

    internal Bench RenamePart(string reference, string newReference) => this with
    {
        Trimmers = Trimmers.TryGetValue(reference, out var percent)
            ? Trimmers.Remove(reference).Add(newReference, percent)
            : Trimmers,
        Sweep = Sweep?.RenamePart(reference, newReference),
        Channels = Channels is { } channels ? [.. channels.Select(channel => channel.RenamePart(reference, newReference))] : null,
        X = X?.RenamePart(reference, newReference),
        Ac = Ac?.RenamePart(reference, newReference),
        AcChannels = AcChannels is { } acChannels ? [.. acChannels.Select(channel => channel.RenamePart(reference, newReference))] : null,
        Transient = Transient?.RenamePart(reference, newReference),
        TransientChannels = TransientChannels is { } transientChannels
            ? [.. transientChannels.Select(channel => channel.RenamePart(reference, newReference))]
            : null,
    };

    internal Bench WhereTrimmers(Func<string, bool> keep) => Trimmers.Keys.All(keep)
        ? this
        : this with { Trimmers = Trimmers.RemoveRange(Trimmers.Keys.Where(reference => !keep(reference))) };

    private static string Text(double value) => value.ToString(CultureInfo.InvariantCulture);
}
