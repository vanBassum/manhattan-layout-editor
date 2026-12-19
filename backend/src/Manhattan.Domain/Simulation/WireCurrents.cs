using System.Numerics;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Simulation;

/// <summary>A current through a straight piece of wire, from one end to the other.</summary>
/// <param name="Phasor">
/// A direct current has no imaginary part and is never below 0: the ends say which way it goes. A small signal goes back and
/// forth, and then the ends only say from where to where its phase counts.
/// </param>
public sealed record WireCurrent(GridPoint From, GridPoint To, Complex Phasor)
{
    /// <summary>How large it is, or its amplitude. Never below 0.</summary>
    public double Amps => Phasor.Magnitude;
}

/// <summary>A stretch of wire without a branch: the same current runs through all of it.</summary>
/// <param name="Series">The pins that it ends at and that nothing else is connected to, so that they have the same current.</param>
/// <param name="Current">On its longest straight piece. Null when the schematic does not tell how the current divides.</param>
public sealed record WireStretch(IReadOnlyList<Wire> Pieces, IReadOnlyList<PinId> Series, WireCurrent? Current);

/// <summary>Where the current of a stretch of wire goes to, whatever the currents are.</summary>
/// <param name="Flow">On its longest straight piece. Null when the schematic does not tell how the current divides.</param>
public sealed record WireRoute(IReadOnlyList<Wire> Pieces, IReadOnlyList<PinId> Series, WireFlow? Flow);

/// <param name="Pins">What runs from one end to the other is what these take together. Below 0 it runs back.</param>
public sealed record WireFlow(GridPoint From, GridPoint To, IReadOnlyList<PinId> Pins);

/// <summary>
/// How the currents of the parts run through the wires of the schematic. What the pins on one side of a piece of wire
/// take, comes through that piece. Where a current can go two ways, how it divides depends on the copper and not on the
/// schematic, so nothing is said about it: in a loop of wires, and between two labels of the same net.
/// </summary>
public static class WireCurrents
{
    /// <param name="ampsInto">What flows into each part, by pin.</param>
    public static IReadOnlyList<WireStretch> Of(Design design, IReadOnlyDictionary<PinId, Complex> ampsInto)
    {
        return [.. RoutesIn(design).Select(route => new WireStretch(route.Pieces, route.Series, route.Flow is { } flow ? CurrentOf(flow) : null))];

        WireCurrent CurrentOf(WireFlow flow)
        {
            var taken = flow.Pins.Aggregate(Complex.Zero, (sum, pin) => sum + ampsInto.GetValueOrDefault(pin));
            return taken.Real >= 0 ? new(flow.From, flow.To, taken) : new(flow.To, flow.From, -taken);
        }
    }

    /// <summary>In the order of the stretches of <see cref="Of"/>.</summary>
    public static IReadOnlyList<WireRoute> RoutesIn(Design design)
    {
        var connectivity = design.Connect();
        var pinsAt = design.Parts.Values.SelectMany(part => part.PinEnds).ToLookup(pin => pin.End, pin => pin.Pin);
        var openAt = OpenLabels(design, connectivity);
        var piecesAt = connectivity.Pieces.SelectMany(piece => new[] { (At: piece.Start, piece), (At: piece.End, piece) })
            .ToLookup(end => end.At, end => end.piece);

        var flows = new Dictionary<Wire, WireFlow>();
        foreach (var piece in connectivity.Pieces)
        {
            var start = Side(piece, piece.Start);
            var end = Side(piece, piece.End);
            var hasSource = IsDriven(design, connectivity.NetOf(piece));
            if (start.Contains(piece.End) || (start.Overlaps(openAt) && end.Overlaps(openAt))
                || (hasSource && !start.Overlaps(openAt) && !end.Overlaps(openAt)))
            {
                continue;
            }

            flows[piece] = end.Overlaps(openAt)
                ? new(piece.End, piece.Start, PinsOn(start))
                : new(piece.Start, piece.End, PinsOn(end));
        }

        // Around a corner it is the same current.
        var stretches = new UnionFind<Wire>();
        foreach (var pieces in piecesAt)
        {
            if (pieces.Count() == 2 && !pinsAt.Contains(pieces.Key) && !openAt.Contains(pieces.Key))
            {
                stretches.Join(pieces.First(), pieces.Last());
            }
        }

        return
        [
            .. connectivity.Pieces.GroupBy(stretches.GroupOf).Select(stretch => new WireRoute(
                [.. stretch],
                [.. stretch.SelectMany(piece => new[] { piece.Start, piece.End }).Where(IsEndAtOnePin).Select(end => pinsAt[end].Single())],
                stretch.Select(piece => flows.GetValueOrDefault(piece)).OfType<WireFlow>().MaxBy(Length))),
        ];

        bool IsEndAtOnePin(GridPoint point) => piecesAt[point].Count() == 1 && pinsAt[point].Count() == 1 && !openAt.Contains(point);

        PinId[] PinsOn(HashSet<GridPoint> points) => [.. points.SelectMany(point => pinsAt[point])];

        // Everything that is connected to the point without this piece.
        HashSet<GridPoint> Side(Wire without, GridPoint point)
        {
            var reached = new HashSet<GridPoint> { point };
            var next = new Queue<GridPoint>(reached);
            while (next.TryDequeue(out var at))
            {
                foreach (var piece in piecesAt[at].Where(piece => piece != without))
                {
                    var other = piece.Start == at ? piece.End : piece.Start;
                    if (reached.Add(other))
                    {
                        next.Enqueue(other);
                    }
                }
            }

            return reached;
        }
    }

    /// <summary>Whether a source or a supply on the bench delivers on the net: at its labels.</summary>
    private static bool IsDriven(Design design, string? net) =>
        net is not null && (design.Bench.Sources.ContainsKey(net)
            || design.Bench.Supplies.Values.Any(supply => supply.Positive == net || supply.Negative == net));

    /// <summary>Where a current can come in or go out: through the same label elsewhere, a source, a supply or ground.</summary>
    private static HashSet<GridPoint> OpenLabels(Design design, Connectivity connectivity) =>
    [
        .. design.Wiring.Labels.GroupBy(label => connectivity.NetAt(label.Position))
            .Where(net => net.Select(label => connectivity.GroupOf(label.Position)).Distinct().Count() > 1
                || IsDriven(design, net.Key)
                || net.Any(label => NetLabel.IsGround(label.Name)))
            .SelectMany(net => net.Select(label => label.Position)),
    ];

    private static int Length(WireFlow flow) =>
        Math.Abs(flow.To.X - flow.From.X) + Math.Abs(flow.To.Y - flow.From.Y);
}
