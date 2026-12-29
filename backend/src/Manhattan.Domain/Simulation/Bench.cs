using System.Collections.Immutable;
using System.Globalization;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// What the circuit is measured with: the instruments around it, how its trimmers are set, how warm it is, and how its
/// semiconductors behave. It belongs to the design, so a version says everything about a measurement.
/// </summary>
public sealed record Bench
{
    public const double DefaultTemperature = 25;

    private const int MaxChannels = 8;

    public static Bench Empty { get; } = new();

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

    /// <summary>What says how warm the circuit is. Null: it is as warm as a room.</summary>
    public BenchEnvironment? Environment { get; private init; }

    /// <summary>By the value of the parts that behave like it, such as "BC546", whatever its case.</summary>
    public ImmutableSortedDictionary<string, SpiceModel> Models { get; private init; } =
        ImmutableSortedDictionary.Create<string, SpiceModel>(StringComparer.OrdinalIgnoreCase);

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

    /// <summary>The unit of everything that the instruments read, by what a formula calls it, such as "V1.Current".</summary>
    public IReadOnlyDictionary<string, string> Readings
    {
        get
        {
            IEnumerable<(string Name, string Unit)> readings =
            [
                .. Supplies.Keys.SelectMany(name => new[] { ($"{name}.Voltage", "V"), ($"{name}.Current", "A"), ($"{name}.Power", "W") }),
                .. Meters.Keys.Select(name => ($"{name}.Voltage", "V")),
                .. Environment is null ? [] : new[] { (BenchEnvironment.Setting, "°C") },
                .. Sweepers.Values.Select(sweeper => (sweeper.Setting, sweeper.Unit)),
            ];
            return readings.ToDictionary(reading => reading.Name, reading => reading.Unit);
        }
    }

    /// <summary>What makes no sense in the settings of the instruments that only show or sweep: without them the circuit can be measured all the same.</summary>
    public IEnumerable<string> Problems
    {
        get
        {
            var values = new BenchValues(this);
            var hasValues = values.Problems.Select(problem => problem.Instrument).ToHashSet();
            return
            [
                .. from sweeper in values.Numbers.Sweepers.Values
                   where !hasValues.Contains(sweeper.Name) && sweeper.Problem is not null
                   select $"{sweeper.Name}: {sweeper.Problem}",
                .. Plotters.Values.SelectMany(plotter => plotter.ProblemsWith(Readings)),
            ];
        }
    }

    private Bench()
    {
    }

    /// <summary>The same bench with a number in place of every formula that has a value.</summary>
    public Bench InNumbers => new BenchValues(this).Numbers;

    /// <summary>Whether a supply holds the net, or drives its current through it.</summary>
    public bool IsDriven(string net) => Supplies.Values.Any(supply => supply.Positive == net || supply.Negative == net);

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

    /// <summary>Keeps everything that names an instrument, when it is called otherwise.</summary>
    internal Bench WithInstrumentRenamedElsewhere(string name, string newName) => this with
    {
        Supplies = Supplies.ToImmutableSortedDictionary(
            supply => supply.Key, supply => supply.Value.WithInstrumentRenamed(name, newName), NaturalOrder.Comparer),
        Environment = Environment is { } environment
            ? environment with { Formula = InstrumentFormula.WithInstrumentRenamed(environment.Formula, name, newName) }
            : null,
        Plotters = Plotters.ToImmutableSortedDictionary(
            plotter => plotter.Key, plotter => plotter.Value.WithInstrumentRenamed(name, newName), NaturalOrder.Comparer),
        Sweepers = Sweepers.ToImmutableSortedDictionary(
            sweeper => sweeper.Key, sweeper => sweeper.Value.WithInstrumentRenamed(name, newName), NaturalOrder.Comparer),
        Ac = Ac?.Rename(name, newName),
        AcChannels = AcChannels is { } acChannels ? [.. acChannels.Select(channel => channel.Rename(name, newName))] : null,
        Transient = Transient?.Rename(name, newName),
        TransientChannels = TransientChannels is { } channels ? [.. channels.Select(channel => channel.Rename(name, newName))] : null,
    };

    /// <summary>The same bench with other settings of its instruments, as when their formulas are worked out.</summary>
    internal Bench WithNumbers(
        Func<Supply, Supply> supplies, Func<BenchEnvironment, BenchEnvironment> environment, Func<Sweeper, Sweeper> sweepers) => this with
        {
            Supplies = Supplies.ToImmutableSortedDictionary(supply => supply.Key, supply => supplies(supply.Value), NaturalOrder.Comparer),
            Environment = Environment is null ? null : environment(Environment),
            Sweepers = Sweepers.ToImmutableSortedDictionary(sweeper => sweeper.Key, sweeper => sweepers(sweeper.Value), NaturalOrder.Comparer),
        };

    /// <summary>The same bench while its sweeper is somewhere in its range.</summary>
    internal Bench WithSweeperAt(string name, double value) => Sweepers.TryGetValue(name, out var sweeper)
        ? this with { Sweepers = Sweepers.SetItem(name, sweeper with { Position = value }) }
        : throw new DomainException($"There is no sweeper {name} on the bench.");

    /// <param name="percent">Null when it is not known.</param>
    public Bench WithTrimmer(string reference, double? percent) => percent switch
    {
        null => this with { Trimmers = Trimmers.Remove(reference) },
        >= 0 and <= 100 => this with { Trimmers = Trimmers.SetItem(reference, percent.Value) },
        _ => throw new DomainException($"The position of {reference} is from 0 to 100%, not {Text(percent.Value)}%."),
    };

    /// <param name="environment">Null takes it away.</param>
    public Bench WithEnvironment(BenchEnvironment? environment)
    {
        environment?.Check();
        return this with { Environment = environment };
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

    public Bench WithAc(AcSetup? ac) => this with { Ac = ac };

    public Bench WithTransient(TransientSetup? transient) => this with { Transient = transient };

    public Bench WithSpectrum(SpectrumSetup? spectrum)
    {
        spectrum?.Check();
        return this with { Spectrum = spectrum };
    }

    /// <param name="channels">Null when nobody chose.</param>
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
        Ac = Ac?.Rename(reference, newReference),
        AcChannels = AcChannels is { } acChannels ? [.. acChannels.Select(channel => channel.Rename(reference, newReference))] : null,
        Transient = Transient?.Rename(reference, newReference),
        TransientChannels = TransientChannels is { } transientChannels
            ? [.. transientChannels.Select(channel => channel.Rename(reference, newReference))]
            : null,
    };

    internal Bench WhereTrimmers(Func<string, bool> keep) => Trimmers.Keys.All(keep)
        ? this
        : this with { Trimmers = Trimmers.RemoveRange(Trimmers.Keys.Where(reference => !keep(reference))) };

    private static string Text(double value) => value.ToString(CultureInfo.InvariantCulture);
}
