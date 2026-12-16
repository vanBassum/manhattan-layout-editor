using System.Collections.Immutable;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Schematics;

/// <summary>
/// What the schematic connects. Pins, wire ends and labels in the same place are connected, and so is whatever lies on a
/// wire. Labels with the same name are one net.
/// </summary>
/// <remarks>
/// A net is called after its label. Without a label it is called after its first pin, such as "R4.2"; a pin that is
/// connected to nothing is on no net.
/// </remarks>
public sealed class Connectivity
{
    private readonly UnionFind<GridPoint> _touching = new();
    private readonly Dictionary<GridPoint, string> _netByGroup = [];

    /// <summary>The wires cut wherever something connects, so every piece connects only at its ends.</summary>
    internal IReadOnlyCollection<Wire> Pieces { get; }

    public Netlist Netlist { get; }

    /// <summary>Where three or more connections meet, drawn as a dot.</summary>
    public ImmutableArray<GridPoint> Junctions { get; }

    /// <summary>Wire ends that connect to nothing.</summary>
    public ImmutableArray<GridPoint> LooseEnds { get; }

    /// <summary>Labels on no wire and no pin.</summary>
    public ImmutableArray<NetLabel> LooseLabels { get; }

    /// <summary>The names of nets that are connected although their labels differ.</summary>
    public ImmutableArray<ImmutableArray<string>> Shorts { get; }

    public Connectivity(IReadOnlyCollection<Part> parts, Wiring wiring)
    {
        var pins = parts.SelectMany(part => part.PinEnds).ToList();
        var pinPoints = pins.Select(pin => pin.End).ToList();
        var labelPoints = wiring.Labels.Select(label => label.Position).ToHashSet();
        Pieces = Cut(wiring.Wires, pinPoints.Concat(labelPoints));
        foreach (var piece in Pieces)
        {
            _touching.Join(piece.Start, piece.End);
        }

        var wireEnds = Pieces.SelectMany(piece => new[] { piece.Start, piece.End }).ToList();
        var connections = wireEnds.Concat(pinPoints).CountBy(point => point).ToDictionary();
        Junctions = [.. connections.Where(point => point.Value >= 3).Select(point => point.Key).Order()];
        LooseEnds = [.. wireEnds.Where(end => connections[end] == 1 && !labelPoints.Contains(end)).Order()];
        LooseLabels = [.. wiring.Labels.Where(label => !connections.ContainsKey(label.Position))];
        Shorts =
        [
            .. wiring.Labels.GroupBy(label => GroupOf(label.Position))
                .Select(group => group.Select(label => label.Name).Distinct().Order(NaturalOrder.Comparer).ToImmutableArray())
                .Where(names => names.Length > 1),
        ];

        Netlist = new(NameNets(pins, wiring.Labels));
    }

    /// <summary>The net the wire is on; null when it reaches no label and at most one pin.</summary>
    public string? NetOf(Wire wire) => NetAt(wire.Start);

    /// <summary>The net of whatever connects at the point; null when that is nothing, or on no net.</summary>
    public string? NetAt(GridPoint point) => _netByGroup.GetValueOrDefault(GroupOf(point));

    /// <summary>The point that stands for everything that touches <paramref name="point"/>, directly or through wires.</summary>
    internal GridPoint GroupOf(GridPoint point) => _touching.GroupOf(point);

    private List<(PinId, string)> NameNets(List<(PinId Pin, GridPoint End)> pins, ImmutableArray<NetLabel> labels)
    {
        // Labels that touch although their names differ make one net of both names, also where those are used elsewhere.
        var sameNet = new UnionFind<string>();
        foreach (var names in Shorts)
        {
            foreach (var name in names.Skip(1))
            {
                sameNet.Join(name, names[0]);
            }
        }

        var firstName = labels.Select(label => label.Name).Distinct().Order(NaturalOrder.Comparer)
            .GroupBy(sameNet.GroupOf).ToDictionary(net => net.Key, net => net.First());
        foreach (var label in labels)
        {
            _netByGroup[GroupOf(label.Position)] = firstName[sameNet.GroupOf(label.Name)];
        }

        var used = firstName.Values.ToHashSet();
        foreach (var group in pins.GroupBy(pin => GroupOf(pin.End), pin => pin.Pin))
        {
            if (!_netByGroup.ContainsKey(group.Key) && group.Count() > 1)
            {
                var names = group.Order().Select(pin => pin.ToString()).ToList();
                _netByGroup[group.Key] = names.Find(name => !used.Contains(name)) ?? string.Join('-', names);
            }
        }

        return
        [
            .. from pin in pins
               let net = _netByGroup.GetValueOrDefault(GroupOf(pin.End))
               where net is not null
               select (pin.Pin, net),
        ];
    }

    private static HashSet<Wire> Cut(ImmutableArray<Wire> wires, IEnumerable<GridPoint> connectionPoints)
    {
        var points = connectionPoints.Concat(wires.SelectMany(wire => new[] { wire.Start, wire.End })).Distinct().ToList();
        return [.. wires.SelectMany(wire => Wire.Along([.. points.Where(wire.Touches).Order()]))];
    }
}
