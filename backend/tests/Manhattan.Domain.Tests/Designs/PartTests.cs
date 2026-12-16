using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Designs;

public sealed class PartTests
{
    private static readonly Design Divider = Design.Empty
        .AddPart(new("R1", "resistor") { Value = "10k", Nets = Nets(("1", "IN"), ("2", "OUT")) })
        .AddPart(new("R2", "resistor") { Value = "1k", Nets = Nets(("1", "OUT"), ("2", "GND")) })
        .UpdateBoard();

    [Fact]
    public void New_parts_and_islands_do_not_lie_on_each_other()
    {
        var design = Enumerable.Range(3, 12).Aggregate(Divider, (design, k) => design.AddPart(new($"Q{k}", "npn-cbe"))).UpdateBoard();

        Assert.Equal(design.Parts.Count * 3 - 2, design.Parts.Values.SelectMany(part => part.PinEnds).Select(pin => pin.End).Distinct().Count());
        Assert.Equal(["OUT"], design.Connect().Netlist.Nets.Where(net => net.Value.Length > 1).Select(net => net.Key));
        Assert.DoesNotContain(design.AnalyzeBoard().Leads, lead => lead.Status == LeadStatus.Shorted);
        Assert.DoesNotContain(design.AnalyzeBoard().Problems, problem => problem is IslandsOverlap);
    }

    [Fact]
    public void A_design_keeps_its_own_copy_of_the_components_it_uses() =>
        Assert.Equal(["resistor"], Divider.Library.Keys);

    [Fact]
    public void The_symbol_of_a_net_does_not_point_into_the_part()
    {
        // A standing resistor, with pin 1 at the top.
        var upright = Design.Empty.AddPart(new("R1", "resistor")
        {
            Orientation = new(Turn.Quarter),
            Nets = Nets(("1", "GND"), ("2", "VCC")),
        });
        var asUsual = Design.Empty.AddPart(new("R1", "resistor")
        {
            Orientation = new(Turn.Quarter),
            Nets = Nets(("1", "VCC"), ("2", "GND")),
        });

        Assert.All(upright.Wiring.Labels, label => Assert.Equal(Turn.Half, label.Rotation));
        Assert.All(asUsual.Wiring.Labels, label => Assert.Equal(Turn.None, label.Rotation));
    }

    [Fact]
    public void Refuses_a_part_it_cannot_make()
    {
        Refuses("already", () => Divider.AddPart(new("r1", "resistor")));
        Refuses("reference", () => Divider.AddPart(new("1R", "resistor")));
        Refuses("flux", () => Divider.AddPart(new("X1", "flux")));
        Refuses("no pin 3", () => Divider.AddPart(new("R3", "resistor") { Nets = Nets(("3", "IN")) }));
        Refuses("no footprint", () => Divider.AddPart(new("R3", "resistor") { Footprint = "TO-92" }));
        Refuses("R1, R2", () => Divider.SetValue("R9", "1k"));
    }

    [Fact]
    public void Removing_a_part_takes_its_labels_and_the_copper_of_nets_that_are_left_without_pins()
    {
        var design = Divider.RemoveParts(["R1"]);

        Assert.Equal(["R2"], design.Parts.Keys);
        Assert.Equal(["GND", "OUT"], design.Board.Islands.Keys);
        Assert.Equal(["OUT", "GND"], design.Wiring.Labels.Select(label => label.Name));
    }

    [Fact]
    public void Renaming_a_part_keeps_everything_about_it()
    {
        var design = Divider.MovePart("R1", new(3, 4), 45).RenamePart("R1", "R10");

        Assert.Equal(["R2", "R10"], design.Parts.Keys);
        Assert.Equal("10k", design.Parts["R10"].Value);
        Assert.Equal(45, design.Parts["R10"].BoardPlacement!.Rotation);
        Assert.Empty(design.PinsToUpdate());
        Assert.Equal("IN", design.Board.Netlist.NetOf(new("R10", "1")));
        Refuses("already", () => design.RenamePart("R10", "R2"));
        Assert.Contains("r10", design.RenamePart("R10", "r10").Parts.Keys);
    }

    [Fact]
    public void Another_footprint_goes_in_the_same_place_with_unbent_leads()
    {
        var design = Divider.MovePart("R1", new(3, 4), 90).BendLead(new("R1", "1"), new(0, 0)).SetFootprint(["R1"], "1206");

        var placement = design.Parts["R1"].BoardPlacement!;
        Assert.Equal((new(3, 4), 90), (placement.Position, placement.Rotation));
        Assert.Empty(placement.BentLeads);
    }

    [Fact]
    public void A_part_can_be_in_the_schematic_only()
    {
        var design = Divider.SetFootprint(["R2"], null);

        Assert.Equal(["IN", "OUT"], design.Board.Islands.Keys);
        Assert.Equal(["GND", "IN", "OUT"], design.Connect().Netlist.Nets.Keys);
        Assert.Empty(design.PinsToUpdate());
        Assert.Null(design.AddPart(new("I1", "current-source")).Parts["I1"].BoardPlacement);
        Refuses("not on the board", () => design.MovePart("R2", new(0, 0)));
    }

    [Fact]
    public void Changing_a_component_changes_the_parts_that_are_one()
    {
        var resistor = BuiltInLibrary.Find("resistor")!;
        var onlyChips = new ComponentDefinition("resistor", "Chip resistor", resistor.Pins, resistor.Symbol, [resistor.Footprint("1206")]);

        var design = Divider.SaveDefinition(onlyChips);

        Assert.All(design.Parts.Values, part => Assert.Equal("1206", part.BoardPlacement!.Footprint.Name));
        Assert.Equal("Axial-10.16", Divider.Parts["R1"].BoardPlacement!.Footprint.Name);
    }

    [Fact]
    public void Another_pin_order_connects_other_pins_to_the_same_wires()
    {
        var design = Design.Empty
            .AddPart(new("Q1", "npn-cbe") { Nets = Nets(("1", "COLLECTOR"), ("2", "BASE"), ("3", "EMITTER")) })
            .AssignDefinition(["Q1"], "npn-ebc");

        Assert.Equal("COLLECTOR", design.Connect().Netlist.NetOf(new("Q1", "3")));
        Assert.Equal("TO-92", design.Parts["Q1"].BoardPlacement!.Footprint.Name);
    }

    [Fact]
    public void A_kind_with_fewer_pins_takes_the_others_off_the_board()
    {
        var design = Design.Empty
            .AddPart(new("RV1", "trimmer") { Nets = Nets(("1", "A"), ("2", "B"), ("3", "C")) })
            .SetNoConnects("RV1", ["3"])
            .UpdateBoard()
            .AssignDefinition(["RV1"], "resistor");

        Assert.Equal(["A", "B"], design.Board.Islands.Keys);
        Assert.Empty(design.Parts["RV1"].NoConnects);
    }

    private static Dictionary<string, string> Nets(params (string Pin, string Net)[] nets) =>
        nets.ToDictionary(net => net.Pin, net => net.Net);

    private static void Refuses(string because, Func<Design> edit) =>
        Assert.Contains(because, Assert.Throws<DomainException>(edit).Message, StringComparison.Ordinal);
}
