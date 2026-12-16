namespace Manhattan.Domain.Geometry;

/// <summary>Finds room for something new, so it never lands on what is already there.</summary>
internal static class FreeSpot
{
    /// <summary>
    /// The top left of the first free place for a rectangle of this size, searched row by row from the top left
    /// of what is there, at least <paramref name="gap"/> away from all of it.
    /// </summary>
    public static Point Find(IReadOnlyCollection<Rect> occupied, double width, double height, double gap, double rowWidth)
    {
        if (Rect.Around(occupied.SelectMany(rect => rect.Corners)) is not { } bounds)
        {
            return default;
        }

        var lastX = Math.Max(bounds.Right, bounds.X + rowWidth) - width;
        var y = bounds.Y;
        while (true)
        {
            var x = bounds.X;
            var nextRow = double.PositiveInfinity;
            do
            {
                var room = new Rect(x, y, width, height).Inflate(gap);
                var inTheWay = occupied.Where(room.Overlaps).ToList();
                if (inTheWay.Count == 0)
                {
                    return new(x, y);
                }

                // Nothing fits before the end of what is in the way: to the right of it, or else below it.
                x = inTheWay.Max(rect => rect.Right) + gap;
                nextRow = Math.Min(nextRow, inTheWay.Min(rect => rect.Bottom) + gap);
            }
            while (x <= lastX);

            y = nextRow;
        }
    }
}
