using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Designs;

/// <summary>The schematic has R1 between A and B and R2 between B and C; the board is up to date.</summary>
public sealed class UpdateBoardTests
{
    private static readonly Rect CopperOfA = new(0, 0, 5, 5);
    private static readonly Rect CopperOfB = new(5, 0, 5, 5);

    private static readonly Design UpToDate = Design.Empty
        .AddPart(new("R1", "resistor") { Footprint = "1206" })
        .AddPart(new("R2", "resistor") { Footprint = "1206" })
        .Label("A", "B", "B", "C")
        .UpdateBoard()
        .SetIsland(new("A", [CopperOfA]))
        .SetIsland(new("B", [CopperOfB]));

    [Fact]
    public void The_board_waits_for_an_update()
    {
        var changed = UpToDate.Label("A", "B", "D", "C");

        Assert.Equal(["A", "B", "C"], changed.Board.Islands.Keys);
        Assert.Equal([new("R1", "2"), new("R2", "1")], changed.PinsToUpdate());
        Assert.Equal(["A", "B", "C", "D"], changed.UpdateBoard().Board.Islands.Keys);
        Assert.Empty(changed.UpdateBoard().PinsToUpdate());
    }

    [Fact]
    public void Copper_goes_to_the_new_name_of_its_net()
    {
        var renamed = UpToDate.Label("A", "OUT", "OUT", "C");

        Assert.Empty(renamed.PinsToUpdate());
        Assert.Equal(CopperOfB, Assert.Single(renamed.UpdateBoard().Board.Islands["OUT"].Rects));
    }

    [Fact]
    public void Copper_goes_with_its_pins_when_two_nets_swap_names()
    {
        var swapped = UpToDate.Label("B", "A", "A", "C").UpdateBoard();

        Assert.Equal(CopperOfA, Assert.Single(swapped.Board.Islands["B"].Rects));
        Assert.Equal(CopperOfB, Assert.Single(swapped.Board.Islands["A"].Rects));
    }

    [Fact]
    public void Joined_nets_keep_the_copper_of_the_one_with_the_most_pins()
    {
        var joined = UpToDate.Label("A", "A", "A", "C").UpdateBoard();

        Assert.Equal(["A", "C"], joined.Board.Islands.Keys);
        Assert.Equal(CopperOfB, Assert.Single(joined.Board.Islands["A"].Rects));
    }
}

internal static class DesignLabels
{
    /// <summary>Puts these nets on the pins of R1 and R2.</summary>
    public static Design Label(this Design design, params string[] nets) =>
        design.SetLabels(design.Parts.Values.SelectMany(part => part.PinEnds).Zip(nets, (pin, net) =>
            new NetLabel(pin.End, net)));
}
