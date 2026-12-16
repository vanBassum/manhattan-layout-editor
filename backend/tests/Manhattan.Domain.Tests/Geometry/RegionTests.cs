using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Tests.Geometry;

public sealed class RegionTests
{
    [Fact]
    public void Contains_its_edges_and_not_the_corner_an_L_leaves_open()
    {
        var region = Region.Union([new(0, 0, 10, 2), new(0, 2, 2, 8)]);

        Assert.True(region.Contains(new(10, 2)));
        Assert.True(region.Contains(new(1, 2)));
        Assert.False(region.Contains(new(3, 3)));
    }

    [Fact]
    public void Shrinks_along_outer_and_inner_edges_but_not_between_rectangles_that_share_an_edge()
    {
        var region = Region.Union([new(0, 0, 5, 4), new(5, 0, 5, 4)]).Shrink(1);

        Assert.True(region.Contains(new(5, 2)));
        Assert.True(region.Contains(new(1, 1)));
        Assert.False(region.Contains(new(0.9, 2)));
        Assert.False(region.Contains(new(5, 0.9)));
    }

    [Theory]
    [InlineData(0.3, 2)]
    [InlineData(0.5, 1)]
    public void Falls_apart_where_it_is_narrower_than_what_is_taken_off_both_sides(double neck, int pieces) =>
        Assert.Equal(pieces, Region.Union([new(0, 0, 4, 4), new(4, 1, 2, neck), new(6, 0, 4, 4)]).Shrink(0.2).CountPieces());

    [Fact]
    public void Pieces_that_only_touch_at_a_corner_are_separate()
    {
        Assert.Equal(2, Region.Union([new(0, 0, 1, 1), new(1, 1, 1, 1)]).CountPieces());
        Assert.Equal(1, Region.Union([new(0, 0, 1, 1), new(1, 0, 1, 1)]).CountPieces());
        Assert.Equal(1, Region.Union([new(10.16, 0, 12.7, 1), new(22.86, 0, 1, 1)]).CountPieces());
    }

    [Fact]
    public void Outlines_an_area_clockwise_and_a_hole_in_it_the_other_way()
    {
        var ring = Region.Union([new(0, 0, 3, 1), new(0, 2, 3, 1), new(0, 1, 1, 1), new(2, 1, 1, 1)]);

        var loops = ring.Outline();

        Assert.Equal(2, loops.Count);
        Assert.Equal([9, -1], loops.Select(SignedArea).OrderDescending());
        Assert.All(loops, loop => Assert.Equal(4, loop.Count));
    }

    [Fact]
    public void Outlines_areas_that_touch_at_a_corner_each_on_their_own()
    {
        var loops = Region.Union([new(0, 0, 1, 1), new(1, 1, 1, 1)]).Outline();

        Assert.Equal([1, 1], loops.Select(SignedArea));
    }

    /// <summary>Positive for a loop that runs clockwise on screen.</summary>
    private static double SignedArea(IReadOnlyList<Point> loop) =>
        loop.Zip([.. loop.Skip(1), loop[0]]).Sum(side => (side.First.X * side.Second.Y) - (side.Second.X * side.First.Y)) / 2;
}
