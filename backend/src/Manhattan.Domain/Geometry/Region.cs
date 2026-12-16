namespace Manhattan.Domain.Geometry;

/// <summary>
/// An area made of upright rectangles, such as the copper of an island. It is kept as a grid through all the
/// rectangles' edges, with every cell filled or empty.
/// </summary>
public sealed class Region
{
    private readonly double[] _xs;
    private readonly double[] _ys;
    private readonly bool[,] _filled;

    private Region(double[] xs, double[] ys, bool initiallyFilled)
    {
        (_xs, _ys) = (xs, ys);
        _filled = new bool[Columns, Rows];
        if (initiallyFilled)
        {
            foreach (var (column, row) in Cells())
            {
                _filled[column, row] = true;
            }
        }
    }

    private int Columns => Math.Max(_xs.Length - 1, 0);

    private int Rows => Math.Max(_ys.Length - 1, 0);

    /// <summary>The area that at least one of the rectangles covers.</summary>
    public static Region Union(IReadOnlyCollection<Rect> rects)
    {
        var region = new Region(
            Edges(rects.SelectMany(r => new[] { r.X, r.Right })),
            Edges(rects.SelectMany(r => new[] { r.Y, r.Bottom })),
            initiallyFilled: false);
        foreach (var rect in rects)
        {
            region.Mark(rect, filled: true);
        }

        return region;
    }

    /// <summary>Whether the point lies in the area or on its edge.</summary>
    public bool Contains(Point point)
    {
        for (var column = 0; column < Columns; column++)
        {
            if (!IsBetween(point.X, _xs[column], _xs[column + 1]))
            {
                continue;
            }

            for (var row = 0; row < Rows; row++)
            {
                if (_filled[column, row] && IsBetween(point.Y, _ys[row], _ys[row + 1]))
                {
                    return true;
                }
            }
        }

        return false;

        static bool IsBetween(double value, double low, double high) =>
            value >= low - Rect.Tolerance && value <= high + Rect.Tolerance;
    }

    /// <summary>
    /// What is left when a strip of width <paramref name="margin"/> goes all along the edge. A part narrower than
    /// two strips disappears, so one area can fall apart into several.
    /// </summary>
    public Region Shrink(double margin)
    {
        if (margin <= 0 || Columns == 0)
        {
            return this;
        }

        var removed = EmptyRuns().Select(empty => empty.Inflate(margin)).ToList();
        var bounds = new Rect(_xs[0], _ys[0], _xs[^1] - _xs[0], _ys[^1] - _ys[0]);
        var shrunk = new Region(
            Edges(removed.SelectMany(r => new[] { r.X, r.Right }).Where(x => x > bounds.X && x < bounds.Right)
                .Concat([bounds.X, bounds.Right])),
            Edges(removed.SelectMany(r => new[] { r.Y, r.Bottom }).Where(y => y > bounds.Y && y < bounds.Bottom)
                .Concat([bounds.Y, bounds.Bottom])),
            initiallyFilled: true);
        foreach (var rect in removed)
        {
            shrunk.Mark(rect, filled: false);
        }

        return shrunk;
    }

    /// <summary>How many separate areas there are. Touching at a corner only is separate.</summary>
    public int CountPieces()
    {
        var seen = new bool[Columns, Rows];
        var pieces = 0;
        foreach (var start in Cells())
        {
            if (!IsFilled(start.Column, start.Row) || seen[start.Column, start.Row])
            {
                continue;
            }

            pieces++;
            var toVisit = new Stack<(int Column, int Row)>([start]);
            while (toVisit.TryPop(out var cell))
            {
                var (column, row) = cell;
                if (!IsFilled(column, row) || seen[column, row])
                {
                    continue;
                }

                seen[column, row] = true;
                toVisit.Push((column + 1, row));
                toVisit.Push((column - 1, row));
                toVisit.Push((column, row + 1));
                toVisit.Push((column, row - 1));
            }
        }

        return pieces;
    }

    /// <summary>
    /// The edge as closed loops of corner points: clockwise around an area, counter-clockwise around a hole in it.
    /// </summary>
    public IReadOnlyList<IReadOnlyList<Point>> Outline()
    {
        // Every side between a filled and an empty cell, with the filled cell on its right hand.
        var sides = new Dictionary<(int X, int Y), List<(int X, int Y)>>();
        void AddSide((int, int) from, (int, int) to)
        {
            if (!sides.TryGetValue(from, out var ends))
            {
                sides[from] = ends = [];
            }

            ends.Add(to);
        }

        foreach (var (x, y) in Cells().Where(cell => _filled[cell.Column, cell.Row]))
        {
            if (!IsFilled(x, y - 1)) AddSide((x, y), (x + 1, y));
            if (!IsFilled(x + 1, y)) AddSide((x + 1, y), (x + 1, y + 1));
            if (!IsFilled(x, y + 1)) AddSide((x + 1, y + 1), (x, y + 1));
            if (!IsFilled(x - 1, y)) AddSide((x, y + 1), (x, y));
        }

        var loops = new List<IReadOnlyList<Point>>();
        foreach (var (start, ends) in sides)
        {
            while (ends.Count > 0)
            {
                var corners = new List<Point>();
                var (at, direction) = (start, (X: 0, Y: 0));
                var firstDirection = direction;
                do
                {
                    // Where two areas meet at a corner there are two ways on; the right turn stays on this area.
                    var options = sides[at];
                    var rightTurn = (X: at.X - direction.Y, Y: at.Y + direction.X);
                    var next = options.Contains(rightTurn) ? rightTurn : options[^1];
                    options.Remove(next);
                    var nextDirection = (X: next.X - at.X, Y: next.Y - at.Y);
                    if (direction == (0, 0))
                    {
                        firstDirection = nextDirection;
                    }
                    else if (nextDirection != direction)
                    {
                        corners.Add(new(_xs[at.X], _ys[at.Y]));
                    }

                    (at, direction) = (next, nextDirection);
                }
                while (at != start);

                if (direction != firstDirection)
                {
                    corners.Add(new(_xs[start.X], _ys[start.Y]));
                }

                loops.Add(corners);
            }
        }

        return loops;
    }

    private bool IsFilled(int column, int row) =>
        column >= 0 && row >= 0 && column < Columns && row < Rows && _filled[column, row];

    private IEnumerable<(int Column, int Row)> Cells()
    {
        for (var row = 0; row < Rows; row++)
        {
            for (var column = 0; column < Columns; column++)
            {
                yield return (column, row);
            }
        }
    }

    /// <summary>The empty part of the grid and a border around it, as rectangles of one row each.</summary>
    private IEnumerable<Rect> EmptyRuns()
    {
        const double border = 1;
        var (left, right) = (_xs[0] - border, _xs[^1] + border);
        yield return new(left, _ys[0] - border, right - left, border);
        yield return new(left, _ys[^1], right - left, border);
        for (var row = 0; row < Rows; row++)
        {
            var (top, height) = (_ys[row], _ys[row + 1] - _ys[row]);
            var emptyFrom = left;
            for (var column = 0; column < Columns; column++)
            {
                if (!_filled[column, row])
                {
                    continue;
                }

                if (emptyFrom < _xs[column])
                {
                    yield return new(emptyFrom, top, _xs[column] - emptyFrom, height);
                }

                emptyFrom = _xs[column + 1];
            }

            yield return new(emptyFrom, top, right - emptyFrom, height);
        }
    }

    private void Mark(Rect rect, bool filled)
    {
        var (firstColumn, endColumn) = (IndexOf(_xs, rect.X), Math.Min(IndexOf(_xs, rect.Right), Columns));
        var (firstRow, endRow) = (IndexOf(_ys, rect.Y), Math.Min(IndexOf(_ys, rect.Bottom), Rows));
        for (var column = firstColumn; column < endColumn; column++)
        {
            for (var row = firstRow; row < endRow; row++)
            {
                _filled[column, row] = filled;
            }
        }
    }

    /// <summary>The first edge at or after <paramref name="value"/>.</summary>
    private static int IndexOf(double[] edges, double value)
    {
        var index = Array.FindIndex(edges, edge => edge >= value - Rect.Tolerance);
        return index < 0 ? edges.Length : index;
    }

    private static double[] Edges(IEnumerable<double> values)
    {
        var edges = new List<double>();
        foreach (var value in values.Order())
        {
            if (edges.Count == 0 || value > edges[^1] + Rect.Tolerance)
            {
                edges.Add(value);
            }
        }

        return [.. edges];
    }
}
