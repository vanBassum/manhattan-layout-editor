using System.Collections.Immutable;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Library;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Designs;

/// <summary>
/// A circuit and the board it is built on. A design never changes: every edit returns a new one, or throws a
/// <see cref="DomainException"/> and leaves nothing half done.
/// </summary>
/// <remarks>
/// The schematic decides what is connected. The board takes those connections over in <see cref="UpdateBoard"/>.
/// </remarks>
public sealed partial record Design
{
    public static Design Empty { get; } = new();

    /// <summary>By reference.</summary>
    public ImmutableSortedDictionary<string, Part> Parts { get; private init; } =
        ImmutableSortedDictionary.Create<string, Part>(NaturalOrder.Comparer);

    /// <summary>The design's own copy of every component it uses or has been given, by id.</summary>
    public ImmutableSortedDictionary<string, ComponentDefinition> Library { get; private init; } =
        ImmutableSortedDictionary.Create<string, ComponentDefinition>(NaturalOrder.Comparer);

    public Wiring Wiring { get; private init; } = Wiring.Empty;

    public Board Board { get; private init; } = Board.Empty;

    public Bench Bench { get; private init; } = Bench.Empty;

    /// <summary>What kinds of parts can take, by name, whatever its case.</summary>
    public ImmutableSortedDictionary<string, LimitSet> LimitSets { get; private init; } =
        ImmutableSortedDictionary.Create<string, LimitSet>(StringComparer.OrdinalIgnoreCase);

    private Design()
    {
    }

    /// <summary>Puts a saved design together again. Refused when its pieces do not belong together.</summary>
    public static Design Restore(
        IEnumerable<ComponentDefinition> library,
        IEnumerable<Part> parts,
        Wiring wiring,
        Board board,
        Bench bench,
        IEnumerable<LimitSet> limitSets)
    {
        var design = limitSets.Aggregate(Empty, (design, set) => design.SetLimits(set.Name, set)) with { Wiring = wiring, Board = board, Bench = bench };
        foreach (var definition in library)
        {
            design = design with { Library = design.Library.Add(definition.Id, definition) };
        }

        foreach (var part in parts)
        {
            // Not held against the bench: a part and an instrument could have the same name once.
            design.RequireFreeReference(part.Reference);
            if (design.Library.GetValueOrDefault(part.Definition.Id) != part.Definition)
            {
                throw new DomainException($"The component of {part.Reference} is not in the library of the design.");
            }

            design = design.With(part);
        }

        return board.Netlist.Nets.Values.SelectMany(pins => pins).Any(pin => !design.IsOnBoard(pin))
            ? throw new DomainException("The board connects pins that are not on it.")
            : design;
    }

    public Connectivity Connect() => new(PartList, Wiring);

    public IReadOnlyList<SchematicProblem> CheckSchematic() => [.. SchematicProblem.Find(PartList, Connect())];

    public BoardAnalysis AnalyzeBoard() => new(Board, PartList);

    /// <summary>
    /// The pins on the board that the schematic connects otherwise than the board does. None when the board is up to date.
    /// </summary>
    public IReadOnlyList<PinId> PinsToUpdate() => BoardNetlist().PinsConnectedOtherwiseIn(Board.Netlist);

    private IReadOnlyCollection<Part> PartList => [.. Parts.Values];

    /// <summary>The schematic's connections between the parts that are on the board.</summary>
    private Netlist BoardNetlist() => Connect().Netlist.Where(IsOnBoard);

    private bool IsOnBoard(PinId pin) =>
        Parts.TryGetValue(pin.Part, out var part) && part.BoardPlacement is not null && part.Definition.HasPin(pin.Number);

    private Part Part(string reference) => Parts.TryGetValue(reference, out var part)
        ? part
        : throw new DomainException(Parts.IsEmpty
            ? $"There is no part \"{reference}\": the design is empty."
            : $"There is no part \"{reference}\". There are {string.Join(", ", Parts.Keys)}.");

    private Design With(Part part) => this with { Parts = Parts.SetItem(part.Reference, part) };

    /// <summary>The design with the pins that are no longer on the board taken out of the board's netlist.</summary>
    private Design WithoutMissingPins() =>
        Board.Netlist.Nets.Values.Any(pins => !pins.All(IsOnBoard)) ? Follow(Board.Netlist.Where(IsOnBoard)) : this;

    private Design Follow(Netlist netlist) => this with
    {
        Board = Board.Follow(netlist, Parts.Values.Select(part => part.BoardPlacement?.Bounds).OfType<Geometry.Rect>()),
    };
}
