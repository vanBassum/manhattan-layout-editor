using System.Collections.Immutable;

namespace Manhattan.Domain.Designs;

/// <summary>Which pins are connected: every net with its pins. A pin on no net is not in it.</summary>
public sealed class Netlist
{
    public static Netlist Empty { get; } = new([]);

    private readonly Dictionary<PinId, string> _netByPin;

    public ImmutableSortedDictionary<string, ImmutableArray<PinId>> Nets { get; }

    public Netlist(IEnumerable<(PinId Pin, string Net)> connections)
    {
        _netByPin = connections.ToDictionary(connection => connection.Pin, connection => connection.Net);
        Nets = _netByPin.GroupBy(entry => entry.Value, entry => entry.Key)
            .ToImmutableSortedDictionary(net => net.Key, net => net.Order().ToImmutableArray(), NaturalOrder.Comparer);
    }

    public string? NetOf(PinId pin) => _netByPin.GetValueOrDefault(pin);

    public Netlist Where(Func<PinId, bool> keep) => new(Connections().Where(connection => keep(connection.Pin)));

    public Netlist RenamePart(string reference, string newReference) => new(Connections().Select(connection =>
        connection.Pin.Part == reference
            ? (connection.Pin with { Part = newReference }, connection.Net)
            : connection));

    /// <summary>
    /// The pins that are connected to other pins here than in <paramref name="other"/>. A net that only has another name
    /// is no difference, and neither is a net of one pin: it connects nothing.
    /// </summary>
    public IReadOnlyList<PinId> PinsConnectedOtherwiseIn(Netlist other) =>
    [
        .. _netByPin.Keys.Union(other._netByPin.Keys)
            .Where(pin => !ConnectedTo(pin).SequenceEqual(other.ConnectedTo(pin)))
            .Order(),
    ];

    private IEnumerable<PinId> ConnectedTo(PinId pin) =>
        NetOf(pin) is { } net && Nets[net] is { Length: > 1 } pins ? pins : [];

    private IEnumerable<(PinId Pin, string Net)> Connections() => _netByPin.Select(entry => (entry.Key, entry.Value));
}
