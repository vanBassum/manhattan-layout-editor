using System.Collections.Immutable;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using Manhattan.Domain;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Projects;

/// <summary>
/// A design as it is in the database, as JSON. Versions are never rewritten, so every format that was ever stored has to
/// stay readable: raise <see cref="CurrentFormat"/> on a change and read the older ones as well.
/// </summary>
/// <param name="Bench">Null in format 1, which also does not say what a component does.</param>
internal sealed record StoredDesign(
    int Format,
    ImmutableArray<ComponentDefinition> Library,
    ImmutableArray<StoredPart> Parts,
    ImmutableArray<ImmutableArray<GridPoint>> Wires,
    ImmutableArray<StoredLabel> Labels,
    double Isolation,
    ImmutableArray<StoredIsland> Islands,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] StoredBench? Bench = null)
{
    /// <summary>The format to write. The next version writes 2: this one can then still read it after a roll back.</summary>
    private const int CurrentFormat = 1;

    private const int NewestFormat = 2;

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
        TypeInfoResolver = new DefaultJsonTypeInfoResolver { Modifiers = { NameSymbolGraphics, LeaveOutBehavior } },
    };

    public static string Write(Design design) => JsonSerializer.Serialize(From(design), Json);

    public static Design Read(string json)
    {
        var stored = JsonSerializer.Deserialize<StoredDesign>(json, Json)!;
        return stored.Format is 1 or NewestFormat
            ? stored.ToDesign()
            : throw new NotSupportedException($"This design was stored in format {stored.Format}, which this version cannot read.");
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
        ]);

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
            Bench?.ToBench() ?? Domain.Simulation.Bench.Empty);
    }

    /// <summary>What a component does, when it still is the one from the built-in library.</summary>
    private static ComponentDefinition WithKnownBehavior(ComponentDefinition definition) =>
        BuiltInLibrary.Find(definition.Id) is { } known && known.Pins.SequenceEqual(definition.Pins)
            ? new(definition.Id, definition.Name, definition.Pins, definition.Symbol, definition.Footprints, known.Behavior)
            : definition;

    private static void LeaveOutBehavior(JsonTypeInfo type)
    {
        if (type.Type == typeof(ComponentDefinition))
        {
            type.Properties.Single(property => property.Name == "behavior").ShouldSerialize = (_, _) => CurrentFormat > 1;
        }
    }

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

internal sealed record StoredPart(
    string Reference,
    string Component,
    string Value,
    GridPoint Position,
    int Rotation,
    bool Mirrored,
    Point? TextOffset,
    ImmutableArray<string> NoConnects,
    StoredMounting? Board)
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
            : null);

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
        NoConnects);
}

/// <param name="BentLeads">By pin number, in the footprint's own coordinates.</param>
internal sealed record StoredMounting(
    string Footprint, Point Position, double Rotation, IReadOnlyDictionary<string, Point> BentLeads);

internal sealed record StoredLabel(GridPoint Position, string Name, LabelStyle Style, int Rotation);

/// <param name="Pins">The pins that the board connects to it, such as "R1.2".</param>
internal sealed record StoredIsland(string Net, ImmutableArray<Rect> Rects, bool Plane, ImmutableArray<string> Pins);

/// <param name="Sources">In volts, by net.</param>
/// <param name="Trimmers">In percent, by reference.</param>
/// <param name="Models">By the value of the parts they are for.</param>
internal sealed record StoredBench(
    IReadOnlyDictionary<string, double> Sources,
    IReadOnlyDictionary<string, double> Trimmers,
    double Temperature,
    IReadOnlyDictionary<string, StoredModel> Models)
{
    public static StoredBench From(Bench bench) => new(
        bench.Sources,
        bench.Trimmers,
        bench.Temperature,
        bench.Models.ToDictionary(model => model.Key, model => StoredModel.From(model.Value)));

    public Bench ToBench()
    {
        var bench = Bench.Empty.WithTemperature(Temperature);
        bench = Sources.Aggregate(bench, (bench, source) => bench.WithSource(source.Key, source.Value));
        bench = Trimmers.Aggregate(bench, (bench, trimmer) => bench.WithTrimmer(trimmer.Key, trimmer.Value));
        return Models.Aggregate(bench, (bench, model) => bench.WithModel(model.Key, model.Value.ToModel()));
    }
}

internal sealed record StoredModel(
    string Name, ModelKind Kind, IReadOnlyDictionary<string, double> Parameters, ImmutableArray<string> Unused, string Origin)
{
    public static StoredModel From(SpiceModel model) => new(model.Name, model.Kind, model.Parameters, model.Unused, model.Origin);

    public SpiceModel ToModel() => new(Name, Kind, Parameters, Unused, Origin);
}
