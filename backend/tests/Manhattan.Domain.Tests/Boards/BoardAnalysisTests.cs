using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Tests.Boards;

/// <summary>R1 is a 1206 chip with its ends at (-1.6, 0) and (1.6, 0), on the nets A and B. The cut is 0.4 mm wide.</summary>
public sealed class BoardAnalysisTests
{
    private static readonly Design OneChip = Design.Empty
        .AddPart(new("R1", "resistor") { Footprint = "1206", Nets = new Dictionary<string, string> { ["1"] = "A", ["2"] = "B" } })
        .UpdateBoard()
        .MovePart("R1", new(0, 0))
        .SetIsland(new("A", [new(-5, -2, 5, 4)]))
        .SetIsland(new("B", [new(0, -2, 5, 4)]));

    [Fact]
    public void A_chip_across_the_cut_connects_both_islands()
    {
        Assert.Empty(OneChip.AnalyzeBoard().Problems);
        Assert.All(OneChip.AnalyzeBoard().Leads, lead => Assert.Equal(LeadStatus.Connected, lead.Status));
    }

    [Fact]
    public void A_lead_on_the_cut_is_open_and_one_past_it_is_shorted()
    {
        Assert.Equal([new LeadOpen(new("R1", "1"), "A")], OneChip.MovePart("R1", new(1.5, 0)).AnalyzeBoard().Problems);
        Assert.Equal([new LeadShorted(new("R1", "1"), "A", "B")], OneChip.MovePart("R1", new(1.9, 0)).AnalyzeBoard().Problems);
    }

    [Fact]
    public void A_pad_keeps_its_leads_off_the_plane_underneath()
    {
        var onPlane = OneChip.SetIsland(new("B", [new(-10, -10, 20, 20)], isPlane: true));

        Assert.Empty(onPlane.AnalyzeBoard().Problems);
        Assert.Equal(
            [new LeadShorted(new("R1", "1"), "A", "B")],
            onPlane.MovePart("R1", new(5, 5)).AnalyzeBoard().Problems);
    }

    [Fact]
    public void An_unconnected_pin_is_unused_until_it_touches_copper()
    {
        var design = OneChip.AddPart(new("R2", "resistor") { Footprint = "1206" });

        Assert.Equal(LeadStatus.Unused, design.AnalyzeBoard().Leads.Last().Status);
        Assert.Contains(new LeadShorted(new("R2", "1"), null, "A"), design.MovePart("R2", new(-2, 1)).AnalyzeBoard().Problems);
    }

    [Fact]
    public void A_lead_cannot_be_longer_than_it_is()
    {
        var problem = Assert.Single(OneChip.BendLead(new("R1", "2"), new(4, 0)).AnalyzeBoard().Problems);

        Assert.Equal("The lead of R1.2 is 2.4 mm long; it can reach 0.5 mm.", problem.Message);
    }

    [Fact]
    public void Islands_may_touch_but_not_overlap()
    {
        var problems = OneChip.SetIsland(new("B", [new(-0.1, -2, 5, 4)])).AnalyzeBoard().Problems;

        Assert.Equal([new IslandsOverlap("A", "B")], problems);
    }

    [Theory]
    [InlineData(0.3, 2)]
    [InlineData(1, 1)]
    public void An_island_is_broken_where_the_cuts_leave_no_copper(double neck, int pieces)
    {
        var problems = OneChip.SetIsland(new("B", [new(0, -2, 5, 4), new(5, 0, 2, neck), new(7, -2, 2, 4)])).AnalyzeBoard().Problems;

        Assert.Equal(pieces == 1 ? [] : [new IslandBroken("B", pieces)], problems);
    }
}
