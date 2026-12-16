namespace Manhattan.Domain.Schematics;

/// <summary>
/// Finds a way for a wire between two points that touches nothing of another group. It remembers what is where, and to
/// which group it belongs; things of one group are connected anyway, so they may touch.
/// </summary>
internal sealed class WireRouter
{
    /// <summary>How far a wire may go around, in grid steps.</summary>
    private const int Detour = 3;

    private readonly List<(GridPoint Point, GridPoint Group)> _points = [];
    private readonly List<(Wire Wire, GridPoint Group)> _wires = [];

    public void Occupy(GridPoint point, GridPoint group) => _points.Add((point, group));

    public void Occupy(Wire wire, GridPoint group)
    {
        _wires.Add((wire, group));
        _points.Add((wire.Start, group));
        _points.Add((wire.End, group));
    }

    /// <summary>
    /// The points of the best free route. It leaves <paramref name="from"/> horizontally or vertically as asked when that
    /// is possible, and bends one step before <paramref name="to"/>. Null when every route is blocked.
    /// </summary>
    public IReadOnlyList<GridPoint>? Route(GridPoint from, GridPoint to, bool horizontal, GridPoint group) =>
        Routes(from, to, horizontal).FirstOrDefault(route => IsFree(route, group));

    private static IEnumerable<GridPoint[]> Routes(GridPoint from, GridPoint to, bool horizontal)
    {
        if (from.X == to.X || from.Y == to.Y)
        {
            yield return [from, to];
        }

        foreach (var startHorizontal in new[] { horizontal, !horizontal })
        {
            var (start, end, across) = startHorizontal
                ? (from.X, to.X, to.Y - from.Y)
                : (from.Y, to.Y, to.X - from.X);
            if (across == 0)
            {
                // A bend would only double the straight line.
                continue;
            }

            var preferred = Math.Abs(end - start) > 1 ? end - Math.Sign(end - start) : start;
            var (low, high) = (Math.Min(start, end), Math.Max(start, end));
            foreach (var bend in Enumerable.Range(low - Detour, high - low + (2 * Detour) + 1)
                .OrderBy(bend => bend < low || bend > high)
                .ThenBy(bend => Math.Abs(bend - preferred)))
            {
                yield return startHorizontal
                    ? [from, new(bend, from.Y), new(bend, to.Y), to]
                    : [from, new(from.X, bend), new(to.X, bend), to];
            }
        }
    }

    private bool IsFree(GridPoint[] route, GridPoint group) =>
        !_wires.Any(other => other.Group != group && route.Any(other.Wire.Touches))
        && !Wire.Along(route).Any(wire => _points.Any(other => other.Group != group && wire.Touches(other.Point)));
}
