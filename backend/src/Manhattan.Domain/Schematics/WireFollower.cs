using System.Collections.Immutable;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Schematics;

/// <summary>Takes the wiring along when symbols move, so that every pin stays connected to what it was connected to.</summary>
internal static class WireFollower
{
    /// <summary>
    /// The wiring after the move from <paramref name="before"/> to <paramref name="after"/>, which hold the same parts in
    /// the same order. Wiring that only connects things that move together moves as a whole; other wires stretch.
    /// </summary>
    public static Wiring Follow(IReadOnlyCollection<Part> before, IReadOnlyCollection<Part> after, Wiring wiring)
    {
        var connections = new Connectivity(before, wiring);
        var pins = before.SelectMany(part => part.PinEnds)
            .Zip(after.SelectMany(part => part.PinEnds), (old, now) => new MovedPin(old.Pin, old.End, now.End))
            .ToLookup(pin => connections.GroupOf(pin.From));
        var pieces = connections.Pieces.ToLookup(piece => connections.GroupOf(piece.Start));
        var labels = wiring.Labels.ToLookup(label => connections.GroupOf(label.Position));
        var groups = pins.Select(group => group.Key)
            .Union(pieces.Select(group => group.Key))
            .Union(labels.Select(group => group.Key))
            .ToList();

        var router = new WireRouter();
        var wires = new List<Wire>();
        var toRoute = new List<(GridPoint From, GridPoint To, bool Horizontal, GridPoint Group)>();
        var newPositions = new Dictionary<GridPoint, GridPoint>();

        void Keep(Wire wire, GridPoint group)
        {
            wires.Add(wire);
            router.Occupy(wire, group);
        }

        foreach (var group in groups)
        {
            var distances = pins[group].Select(pin => pin.To - pin.From).Distinct().ToList();
            if (distances.Count <= 1)
            {
                var distance = distances.FirstOrDefault();
                foreach (var piece in pieces[group])
                {
                    Keep(piece.MoveBy(distance), group);
                    newPositions[piece.Start] = piece.Start + distance;
                    newPositions[piece.End] = piece.End + distance;
                }

                foreach (var label in labels[group])
                {
                    newPositions[label.Position] = label.Position + distance;
                }
            }
            else
            {
                // What is at a pin goes where the pin goes. With several pins there, one that stays keeps it.
                foreach (var pinsAtPoint in pins[group].GroupBy(pin => pin.From))
                {
                    newPositions[pinsAtPoint.Key] = pinsAtPoint.OrderByDescending(pin => pin.To == pin.From).First().To;
                }

                foreach (var piece in pieces[group])
                {
                    var (start, end) = (NewPosition(piece.Start), NewPosition(piece.End));
                    if ((start, end) == (piece.Start, piece.End))
                    {
                        Keep(piece, group);
                    }
                    else
                    {
                        // The bend goes next to the end that moves.
                        var endMoves = end != piece.End;
                        toRoute.Add((endMoves ? start : end, endMoves ? end : start, piece.IsHorizontal, group));
                    }
                }

                toRoute.AddRange(pins[group]
                    .Where(pin => pin.To != NewPosition(pin.From))
                    .Select(pin => (NewPosition(pin.From), pin.To, true, group)));
            }

            foreach (var pin in pins[group])
            {
                router.Occupy(pin.To, group);
            }

            foreach (var label in labels[group])
            {
                router.Occupy(NewPosition(label.Position), group);
            }
        }

        foreach (var (from, to, horizontal, group) in toRoute.Where(route => route.From != route.To))
        {
            var route = router.Route(from, to, horizontal, group)
                ?? throw new DomainException(
                    $"There is no room for the wire from {from} to {to} after this move. Choose another place, or draw the wires again.");
            foreach (var wire in Wire.Along(route))
            {
                Keep(wire, group);
            }
        }

        ImmutableArray<NetLabel> movedLabels =
            [.. wiring.Labels.Select(label => label with { Position = NewPosition(label.Position) })];
        var moved = WithoutStubs(after, new([.. wires], movedLabels), [.. connections.LooseEnds.Select(NewPosition)]);
        var changed = moved.Netlist.PinsConnectedOtherwiseIn(connections.Netlist);
        return changed.Count == 0
            ? new(Join(moved.Pieces, [.. after.SelectMany(part => part.PinEnds).Select(pin => pin.End)]), movedLabels)
            : throw new DomainException(
                $"This move would change what {string.Join(", ", changed)} connect to: symbols or wires would touch. Choose another place.");

        GridPoint NewPosition(GridPoint point) => newPositions.GetValueOrDefault(point, point);
    }

    private sealed record MovedPin(PinId Pin, GridPoint From, GridPoint To);

    /// <summary>
    /// The connections without the stubs that stay behind where a wire now runs back over itself. Ends that were loose
    /// before may stay loose.
    /// </summary>
    private static Connectivity WithoutStubs(IReadOnlyCollection<Part> parts, Wiring wiring, HashSet<GridPoint> looseBefore)
    {
        while (true)
        {
            var connections = new Connectivity(parts, wiring);
            var stubs = connections.LooseEnds.Where(end => !looseBefore.Contains(end)).ToHashSet();
            if (stubs.Count == 0)
            {
                return connections;
            }

            wiring = wiring with
            {
                Wires = [.. connections.Pieces.Where(piece => !stubs.Contains(piece.Start) && !stubs.Contains(piece.End))],
            };
        }
    }

    /// <summary>Makes one wire of pieces in line with each other, except at pins and where other wires meet them.</summary>
    private static ImmutableArray<Wire> Join(IReadOnlyCollection<Wire> pieces, HashSet<GridPoint> pinEnds)
    {
        var ends = pieces.SelectMany(piece => new[] { piece.Start, piece.End }).CountBy(point => point).ToDictionary();
        var joined = new List<Wire>();
        foreach (var line in pieces.GroupBy(piece => (piece.IsHorizontal, piece.IsHorizontal ? piece.Start.Y : piece.Start.X)))
        {
            foreach (var piece in line.OrderBy(piece => piece.Start))
            {
                if (joined.LastOrDefault() is { } last && last.IsHorizontal == piece.IsHorizontal
                    && last.End == piece.Start && ends[piece.Start] == 2 && !pinEnds.Contains(piece.Start))
                {
                    joined[^1] = new(last.Start, piece.End);
                }
                else
                {
                    joined.Add(piece);
                }
            }
        }

        return [.. joined];
    }
}
