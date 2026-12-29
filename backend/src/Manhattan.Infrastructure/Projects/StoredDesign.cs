using System.Collections.Immutable;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using Manhattan.Domain;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Projects;

/// <summary>
/// A design as it is in the database, as JSON. Versions are never rewritten, so every format that was ever stored has to
/// stay readable: raise <see cref="CurrentFormat"/> on a change and read the older ones as well.
/// </summary>
/// <param name="Bench">Null in format 1, which also does not say what a component does. The sweep that formats 3 to 12
/// can have in it is not read: a sweep is of one measurement.</param>
/// <param name="Limits">Null before format 5.</param>
/// <remarks>From format 7 the bench has an analysis of small signals. From format 8 it has one over the time, and a limit can have a pulse.
/// Format 9 says which part of that its spectrum is of. From format 10 a sweep axis can go by a number of points.
/// From format 12 the bench has supplies, and from format 13 those are all that drives it: see <see cref="StoredSources"/>.</remarks>
internal sealed record StoredDesign(
    int Format,
    ImmutableArray<ComponentDefinition> Library,
    ImmutableArray<StoredPart> Parts,
    ImmutableArray<ImmutableArray<GridPoint>> Wires,
    ImmutableArray<StoredLabel> Labels,
    double Isolation,
    ImmutableArray<StoredIsland> Islands,
    StoredBench? Bench = null,
    ImmutableArray<StoredLimitSet>? Limits = null)
{
    private const int CurrentFormat = 13;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        AllowOutOfOrderMetadataProperties = true, // jsonb keeps its keys in its own order
        RespectRequiredConstructorParameters = true,
        Converters =
        {
            new JsonStringEnumConverter(JsonNamingPolicy.CamelCase),
            new NumbersConverter<Point>(2, n => new(n[0], n[1]), p => [p.X, p.Y]),
            new NumbersConverter<GridPoint>(2, n => new((int)n[0], (int)n[1]), p => [p.X, p.Y]),
            new NumbersConverter<Rect>(4, n => new(n[0], n[1], n[2], n[3]), r => [r.X, r.Y, r.Width, r.Height]),
        },
        TypeInfoResolver = new DefaultJsonTypeInfoResolver { Modifiers = { NameSymbolGraphics, NameWaveforms } },
    };

    public static string Write(Design design) => JsonSerializer.Serialize(From(design), Json);

    public static Design Read(string json)
    {
        try
        {
            var stored = JsonSerializer.Deserialize<StoredDesign>(json, Json)!;
            return stored.Format is >= 1 and <= CurrentFormat
                ? stored.ToDesign()
                : throw new NotSupportedException($"This design was stored in format {stored.Format}, which this version cannot read.");
        }
        catch (Exception problem) when (problem is DomainException or JsonException)
        {
            // Not the fault of who asks for it, as the same exceptions are for what comes in.
            throw new InvalidDataException("A stored design cannot be read any more.", problem);
        }
    }

    private static StoredDesign From(Design design) => new(
        CurrentFormat,
        [.. design.Library.Values],
        [.. design.Parts.Values.Select(StoredPart.From)],
        [.. design.Wiring.Wires.Select(wire => ImmutableArray.Create(wire.Start, wire.End))],
        [.. design.Wiring.Labels.Select(label => new StoredLabel(label.Position, label.Name, label.Style, (int)label.Rotation))],
        design.Board.Isolation,
        [
            .. design.Board.Islands.Values.Select(island => new StoredIsland(
                island.Net, island.Rects, island.IsPlane, [.. design.Board.Netlist.Nets[island.Net].Select(pin => pin.ToString())])),
        ],
        StoredBench.From(design.Bench),
        [.. design.LimitSets.Values.Select(StoredLimitSet.From)]);

    private Design ToDesign()
    {
        var library = Library.Select(definition => Format == 1 ? WithKnownBehavior(definition) : definition)
            .ToDictionary(definition => definition.Id);
        var connections = Islands.SelectMany(island => island.Pins.Select(pin => (ParsePin(pin), island.Net)));
        return Design.Restore(
            library.Values,
            Parts.Select(part => part.ToPart(library[part.Component])),
            new(
                [.. Wires.Select(wire => new Wire(wire[0], wire[1]))],
                [.. Labels.Select(label => new NetLabel(label.Position, label.Name, label.Style, (Turn)label.Rotation))]),
            Board.Restore(
                Isolation, new(connections), Islands.Select(island => new Island(island.Net, island.Rects, island.Plane))),
            Bench?.ToBench(Parts.Select(part => part.Reference).ToHashSet()) ?? Domain.Simulation.Bench.Empty,
            Limits?.Select(set => set.ToSet()) ?? []);
    }

    /// <summary>What a component does, when it still is the one from the built-in library.</summary>
    private static ComponentDefinition WithKnownBehavior(ComponentDefinition definition) =>
        BuiltInLibrary.Find(definition.Id) is { } known && known.Pins.SequenceEqual(definition.Pins)
            ? new(definition.Id, definition.Name, definition.Pins, definition.Symbol, definition.Footprints, known.Behavior)
            : definition;

    /// <summary>A reference has no dot in it, so the first one is where the pin number starts.</summary>
    private static PinId ParsePin(string pin)
    {
        var dot = pin.IndexOf('.', StringComparison.Ordinal);
        return new(pin[..dot], pin[(dot + 1)..]);
    }

    private static void NameSymbolGraphics(JsonTypeInfo type)
    {
        if (type.Type == typeof(SymbolGraphic))
        {
            type.PolymorphismOptions = new()
            {
                TypeDiscriminatorPropertyName = "type",
                DerivedTypes =
                {
                    new(typeof(SymbolLine), "line"),
                    new(typeof(SymbolPolygon), "polygon"),
                    new(typeof(SymbolRect), "rect"),
                    new(typeof(SymbolCircle), "circle"),
                    new(typeof(SymbolText), "text"),
                },
            };
        }
    }

    /// <summary>Says which kind of signal it is, and leaves out what follows from the rest.</summary>
    private static void NameWaveforms(JsonTypeInfo type)
    {
        if (!type.Type.IsAssignableTo(typeof(Waveform)))
        {
            return;
        }

        foreach (var derived in type.Properties.Where(property => property.Set is null).ToList())
        {
            type.Properties.Remove(derived);
        }

        if (type.Type == typeof(Waveform))
        {
            type.PolymorphismOptions = new()
            {
                TypeDiscriminatorPropertyName = "type",
                DerivedTypes =
                {
                    new(typeof(SineWave), "sine"),
                    new(typeof(PulseWave), "pulse"),
                    new(typeof(SquareWave), "square"),
                    new(typeof(TriangleWave), "triangle"),
                    new(typeof(StepWave), "step"),
                },
            };
        }
    }

    /// <summary>Writes a value as the list of its numbers.</summary>
    private sealed class NumbersConverter<T>(int count, Func<double[], T> read, Func<T, double[]> write) : JsonConverter<T>
    {
        public override T Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
            JsonSerializer.Deserialize<double[]>(ref reader, options) is { } numbers && numbers.Length == count
                ? read(numbers)
                : throw new JsonException($"A {typeof(T).Name} is {count} numbers.");

        public override void Write(Utf8JsonWriter writer, T value, JsonSerializerOptions options) =>
            JsonSerializer.Serialize(writer, write(value), options);
    }
}

/// <param name="IsKeptOffBoard">Null before format 6. A part with footprints could then only be off the board because
/// somebody took it off.</param>
internal sealed record StoredPart(
    string Reference,
    string Component,
    string Value,
    GridPoint Position,
    int Rotation,
    bool Mirrored,
    Point? TextOffset,
    ImmutableArray<string> NoConnects,
    StoredMounting? Board,
    string? Limits = null,
    bool? IsKeptOffBoard = null)
{
    public static StoredPart From(Part part) => new(
        part.Reference,
        part.Definition.Id,
        part.Value,
        part.SymbolPlacement.Position,
        (int)part.SymbolPlacement.Orientation.Rotation,
        part.SymbolPlacement.Orientation.Mirrored,
        part.SymbolPlacement.TextOffset,
        [.. part.NoConnects],
        part.BoardPlacement is { } placement
            ? new(placement.Footprint.Name, placement.Position, placement.Rotation, placement.BentLeads)
            : null,
        part.ChosenLimits,
        part.IsKeptOffBoard);

    public Part ToPart(ComponentDefinition definition) => Part.Restore(
        Reference,
        definition,
        Value,
        new(Position, new((Turn)Rotation, Mirrored)) { TextOffset = TextOffset },
        Board is null
            ? null
            : new(definition.Footprint(Board.Footprint), Board.Position, Board.Rotation)
            {
                BentLeads = Board.BentLeads.ToImmutableSortedDictionary(NaturalOrder.Comparer),
            },
        IsKeptOffBoard ?? (Board is null && !definition.Footprints.IsEmpty),
        NoConnects,
        Limits);
}

/// <param name="BentLeads">By pin number, in the footprint's own coordinates.</param>
internal sealed record StoredMounting(
    string Footprint, Point Position, double Rotation, IReadOnlyDictionary<string, Point> BentLeads);

internal sealed record StoredLabel(GridPoint Position, string Name, LabelStyle Style, int Rotation);

/// <param name="Pins">The pins that the board connects to it, such as "R1.2".</param>
internal sealed record StoredIsland(string Net, ImmutableArray<Rect> Rects, bool Plane, ImmutableArray<string> Pins);

/// <param name="Sources">In volts, by net. Only before format 13.</param>
/// <param name="Trimmers">In percent, by reference.</param>
/// <param name="Models">By the value of the parts they are for.</param>
/// <param name="Supplies">Null before format 12.</param>
/// <param name="Meters">Null without meters.</param>
/// <param name="Plotters">Null without plotters.</param>
/// <param name="Sweepers">Null without sweepers.</param>
/// <param name="Environment">Null without an environment, and before format 13.</param>
/// <param name="Temperature">Only before format 13: another one than 25 °C is of an environment.</param>
/// <param name="HasChamber">Only before format 13, for an environment of 25 °C.</param>
/// <param name="EnvironmentFormula">Only before format 13.</param>
internal sealed record StoredBench(
    IReadOnlyDictionary<string, double> Trimmers,
    IReadOnlyDictionary<string, StoredModel> Models,
    StoredAc? Ac = null,
    ImmutableArray<AcChannel>? AcChannels = null,
    StoredTransient? Transient = null,
    ImmutableArray<Channel>? TransientChannels = null,
    SpectrumSetup? Spectrum = null,
    ImmutableArray<StoredSupply>? Supplies = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ImmutableArray<Meter>? Meters = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ImmutableArray<Plotter>? Plotters = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ImmutableArray<Sweeper>? Sweepers = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] BenchEnvironment? Environment = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyDictionary<string, double>? Sources = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] double? Temperature = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? HasChamber = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? EnvironmentFormula = null)
{
    public static StoredBench From(Bench bench) => new(
        bench.Trimmers,
        bench.Models.ToDictionary(model => model.Key, model => StoredModel.From(model.Value)),
        bench.Ac is { } ac ? StoredAc.From(ac) : null,
        bench.AcChannels,
        bench.Transient is { } transient ? StoredTransient.Of(transient) : null,
        bench.TransientChannels,
        bench.Spectrum,
        [.. bench.Supplies.Values.Select(StoredSupply.From)],
        bench.Meters.IsEmpty ? null : [.. bench.Meters.Values],
        bench.Plotters.IsEmpty ? null : [.. bench.Plotters.Values],
        bench.Sweepers.IsEmpty ? null : [.. bench.Sweepers.Values],
        bench.Environment);

    /// <param name="parts">The references of all parts: no supply can have one as its name.</param>
    public Bench ToBench(IReadOnlySet<string> parts)
    {
        var bench = Bench.Empty.WithEnvironment(Environment ?? OldEnvironment);
        bench = (Supplies ?? []).Aggregate(bench, (bench, supply) => bench.WithSupply(supply.ToSupply()));
        bench = (Meters ?? []).Aggregate(bench, (bench, meter) => bench.WithMeter(meter));
        bench = (Plotters ?? []).Aggregate(bench, (bench, plotter) => bench.WithPlotter(plotter));
        bench = (Sweepers ?? []).Aggregate(bench, (bench, sweeper) => bench.WithSweeper(sweeper));
        bench = Trimmers.Aggregate(bench, (bench, trimmer) => bench.WithTrimmer(trimmer.Key, trimmer.Value)).WithSpectrum(Spectrum);
        bench = Sources is { } sources
            ? new StoredSources(sources, bench, parts).AddTo(bench, Ac, AcChannels, Transient, TransientChannels)
            : bench.WithAc(Ac?.ToAc()).WithAcChannels(AcChannels).WithTransient(Transient?.ToTransient()).WithTransientChannels(TransientChannels);
        return Models.Aggregate(bench, (bench, model) => bench.WithModel(model.Key, model.Value.ToModel()));
    }

    private BenchEnvironment? OldEnvironment => Temperature is { } celsius && (HasChamber is true || celsius != Bench.DefaultTemperature)
        ? new(celsius, EnvironmentFormula ?? "")
        : null;
}

/// <param name="Kind">Before format 13 it can be "supply" too: a voltage on a net, and as much below 0 on the opposite one.</param>
/// <param name="Points">Not in versions before there was a choice of points: those go by Step.</param>
/// <param name="IsLogarithmic">Not before format 11.</param>
/// <param name="Listed">Not before format 11.</param>
internal sealed record StoredAxis(
    string Kind,
    string? Subject,
    decimal From,
    decimal To,
    decimal Step,
    int? Points = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] bool IsLogarithmic = false,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] ImmutableArray<decimal>? Listed = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Opposite = null)
{
    public const string OldPair = "supply";

    public static StoredAxis Of(SweepAxis axis) => new(
        JsonNamingPolicy.CamelCase.ConvertName($"{axis.Parameter.Kind}"),
        axis.Parameter.Subject,
        axis.From,
        axis.To,
        axis.Step,
        axis.Points,
        axis.IsLogarithmic,
        axis.Listed is { } listed ? [.. listed] : null);

    public SweepAxis ToAxis() => new(new(Enum.Parse<SweepKind>(Kind, ignoreCase: true), Subject), From, To, Step, Points, IsLogarithmic, Listed);
}

internal sealed record StoredAc(StoredFrequencies Frequencies, Excitation? Excitation, StoredAxis? Traces, bool HasTraces)
{
    public static StoredAc From(AcSetup ac) =>
        new(StoredFrequencies.From(ac.Frequencies), ac.Excitation, ac.Traces is null ? null : StoredAxis.Of(ac.Traces), ac.HasTraces);

    public AcSetup ToAc() => new(Frequencies.ToRange(), Excitation, Traces?.ToAxis(), HasTraces);
}

internal sealed record StoredTransient(
    ImmutableArray<Signal> Signals,
    double Start,
    double? Stop,
    double? MaxStep,
    StartPoint From,
    IntegrationMethod Method,
    bool IsVerified,
    StoredAxis? Traces,
    bool HasTraces)
{
    public static StoredTransient Of(TransientSetup setup) => new(
        setup.Signals, setup.Start, setup.Stop, setup.MaxStep, setup.From, setup.Method, setup.IsVerified,
        setup.Traces is null ? null : StoredAxis.Of(setup.Traces), setup.HasTraces);

    public TransientSetup ToTransient() => new(Signals, Start, Stop, MaxStep, From, Method, IsVerified, Traces?.ToAxis(), HasTraces);
}

internal sealed record StoredFrequencies(double Lowest, double Highest, int Points, bool IsLogarithmic)
{
    public static StoredFrequencies From(FrequencyRange range) => new(range.From, range.To, range.Points, range.IsLogarithmic);

    public FrequencyRange ToRange() => new(Lowest, Highest, Points, IsLogarithmic);
}

/// <param name="Formula">Null without a formula.</param>
internal sealed record StoredSupply(
    string Name,
    SupplyKind Kind,
    double Value,
    string Positive,
    string Negative,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Formula = null)
{
    public static StoredSupply From(Supply supply) => new(
        supply.Name, supply.Kind, supply.Value, supply.Positive, supply.Negative, supply.Formula.Length > 0 ? supply.Formula : null);

    public Supply ToSupply() => new(Name, Kind, Value, Positive, Negative, Formula ?? "");
}

internal sealed record StoredModel(
    string Name, ModelKind Kind, IReadOnlyDictionary<string, double> Parameters, ImmutableArray<string> Unused, string Origin)
{
    public static StoredModel From(SpiceModel model) => new(model.Name, model.Kind, model.Parameters, model.Unused, model.Origin);

    public SpiceModel ToModel() => new(Name, Kind, Parameters, Unused, Origin);
}

/// <param name="Value">The value of the parts that it is for by itself.</param>
internal sealed record StoredLimitSet(
    string Name, string? Value, string? Manufacturer, ImmutableArray<string> Packages, StoredLimitSource Source, ImmutableArray<StoredLimit> Limits)
{
    public static StoredLimitSet From(LimitSet set) => new(
        set.Name, set.Value, set.Manufacturer, set.Packages, new(set.Source.Title, set.Source.Url), [.. set.Limits.Select(StoredLimit.From)]);

    public LimitSet ToSet() => new(
        Name, Value, Manufacturer, Packages, new(Source.Title, Source.Url), Limits.Select(limit => limit.ToLimit()));
}

internal sealed record StoredLimitSource(string Title, string? Url);

internal sealed record StoredLimit(
    LimitKind Kind, double Max, PowerCondition? At, string? Condition, int? Page,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] PulseCondition? Pulse = null)
{
    public static StoredLimit From(Limit limit) => new(limit.Kind, limit.Max, limit.At, limit.Condition, limit.Page, limit.Pulse);

    public Limit ToLimit() => new(Kind, Max, At, Condition, Page, Pulse);
}
