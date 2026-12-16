using System.Collections.Immutable;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Boards;

/// <summary>
/// The copper of the board, with an island for every net. The board has its own netlist: the connections it is laid out
/// for. They stay as they are while the schematic changes, until the board is updated.
/// </summary>
public sealed record Board
{
    private const double NewIslandWidth = 12;
    private const double NewIslandHeight = 8;
    private const double NewIslandGap = 4;

    /// <summary>New things are put in rows of at least this length.</summary>
    internal const double RowWidth = 60;

    public static Board Empty { get; } = new();

    /// <summary>The width of the cut between two islands, in mm.</summary>
    public double Isolation { get; private init; } = 0.4;

    public Netlist Netlist { get; private init; } = Netlist.Empty;

    /// <summary>By net; exactly the nets of the netlist.</summary>
    public ImmutableSortedDictionary<string, Island> Islands { get; private init; } =
        ImmutableSortedDictionary.Create<string, Island>(NaturalOrder.Comparer);

    private Board()
    {
    }

    /// <summary>A board as it was saved. Refused when its islands are not those of its nets.</summary>
    public static Board Restore(double isolation, Netlist netlist, IEnumerable<Island> islands)
    {
        var byNet = islands.ToImmutableSortedDictionary(island => island.Net, island => island, NaturalOrder.Comparer);
        return byNet.Keys.SequenceEqual(netlist.Nets.Keys)
            ? (Empty with { Netlist = netlist, Islands = byNet }).SetIsolation(isolation)
            : throw new DomainException("A board has exactly one island for every net.");
    }

    internal Island Island(string net) => Islands.TryGetValue(net, out var island)
        ? island
        : throw new DomainException($"The board has no net \"{net}\". It has {string.Join(", ", Islands.Keys)}.");

    internal Board SetIsland(Island island)
    {
        Island(island.Net);
        return this with { Islands = Islands.SetItem(island.Net, island) };
    }

    internal Board SetIsolation(double isolation) => isolation is > 0 and < 10
        ? this with { Isolation = isolation }
        : throw new DomainException("The cut between islands must be wider than 0 mm and narrower than 10 mm.");

    internal Board RenamePart(string reference, string newReference) =>
        this with { Netlist = Netlist.RenamePart(reference, newReference) };

    /// <summary>
    /// The board for other connections. Copper goes to the net that has most of its pins now, so it survives a net that
    /// gets another name or is joined with another. Copper of a net that is gone goes; a new net gets an island in a
    /// free spot.
    /// </summary>
    internal Board Follow(Netlist netlist, IEnumerable<Rect> parts)
    {
        var candidates =
            from island in Islands.Values
            from net in netlist.Nets.Keys
            let shared = netlist.Nets[net].Count(pin => Netlist.NetOf(pin) == island.Net)
            where shared > 0 || net == island.Net
            orderby shared descending, net == island.Net descending
            select (Island: island, Net: net);
        var islands = new Dictionary<string, Island>();
        var moved = new HashSet<Island>();
        foreach (var (island, net) in candidates)
        {
            if (!islands.ContainsKey(net) && moved.Add(island))
            {
                islands.Add(net, island.Rename(net));
            }
        }

        var occupied = parts.Concat(islands.Values.SelectMany(island => island.Rects)).ToList();
        foreach (var net in netlist.Nets.Keys.Where(net => !islands.ContainsKey(net)))
        {
            var (x, y) = FreeSpot.Find(occupied, NewIslandWidth, NewIslandHeight, NewIslandGap, RowWidth);
            var rect = new Rect(x, y, NewIslandWidth, NewIslandHeight);
            occupied.Add(rect);
            islands.Add(net, new(net, [rect]));
        }

        return this with { Netlist = netlist, Islands = islands.ToImmutableSortedDictionary(NaturalOrder.Comparer) };
    }
}
