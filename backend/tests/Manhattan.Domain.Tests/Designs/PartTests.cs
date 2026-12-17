using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Designs;

public sealed class PartTests
{
    private static readonly Design Divider = Design.Empty
        .AddPart(new("R1", "resistor") { Value = "10k", Footprint = "Axial-10.16", Nets = Nets(("1", "IN"), ("2", "OUT")) })
        .AddPart(new("R2", "resistor") { Value = "1k", Footprint = "Axial-10.16", Nets = Nets(("1", "OUT"), ("2", "GND")) })
        .UpdateBoard();

    [Fact]
    public void New_parts_and_islands_do_not_lie_on_each_other()
    {
        var design = Enumerable.Range(3, 12).Aggregate(Divider, (design, k) => design.AddPart(new($"Q{k}", "npn-cbe") { Footprint = "TO-92" })).UpdateBoard();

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
        var design = Divider.KeepOffBoard(["R2"]);

        Assert.Equal(["IN", "OUT"], design.Board.Islands.Keys);
        Assert.Equal(["GND", "IN", "OUT"], design.Connect().Netlist.Nets.Keys);
        Assert.Empty(design.PinsToUpdate());
        Assert.DoesNotContain(design.AddPart(new("I1", "current-source")).AnalyzeBoard().Problems, problem => problem is FootprintMissing);
        Refuses("not on the board", () => design.MovePart("R2", new(0, 0)));
        Assert.True(design.RenamePart("R2", "RL").Parts["RL"].IsKeptOffBoard);
    }

    [Fact]
    public void A_footprint_is_only_chosen_by_itself_when_there_is_no_other()
    {
        var design = Design.Empty.AddPart(new("RV1", "trimmer")).AddPart(new("Q1", "npn-cbe")).AddPart(new("Q2", "npn-cbe"));

        Assert.Equal("3296W", design.Parts["RV1"].BoardPlacement!.Footprint.Name);
        Assert.Null(design.Parts["Q1"].BoardPlacement);
        Assert.Equal(
            "Not on the board, as the footprint is not chosen yet: Q1, Q2. Choose from TO-92, TO-126, TO-220, SOT-23, or keep off the board.",
            Assert.Single(design.AnalyzeBoard().Problems).Message);
        Assert.Empty(design.SetFootprint(["Q1"], "TO-126").KeepOffBoard(["Q2"]).AnalyzeBoard().Problems);
    }

    [Fact]
    public void The_board_connects_a_part_once_its_footprint_is_chosen()
    {
        var design = Divider.AddPart(new("R3", "resistor") { Nets = Nets(("1", "OUT"), ("2", "GND")) });

        Assert.Empty(design.PinsToUpdate());
        Assert.Contains(new("R3", "1"), design.SetFootprint(["R3"], "1206").PinsToUpdate());
    }

    [Fact]
    public void A_part_kept_off_the_board_can_go_on_it_after_all()
    {
        var part = Divider.KeepOffBoard(["R2"]).SetFootprint(["R2"], "0805").Parts["R2"];

        Assert.Equal("0805", part.BoardPlacement!.Footprint.Name);
        Assert.False(part.IsKeptOffBoard);
    }

    [Fact]
    public void Another_kind_without_the_same_package_needs_a_new_choice()
    {
        var design = Divider.AssignDefinition(["R1"], "diode");

        Assert.True(design.Parts["R1"].NeedsFootprint);
        Assert.Equal(["GND", "OUT"], design.Board.Islands.Keys);
    }

    [Fact]
    public void Another_kind_with_only_one_package_goes_in_the_same_place()
    {
        var design = Divider.MovePart("R1", new(3, 4), 90).AssignDefinition(["R1"], "trimmer");

        var placement = design.Parts["R1"].BoardPlacement!;
        Assert.Equal(("3296W", new(3, 4), 90), (placement.Footprint.Name, placement.Position, placement.Rotation));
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
            .AddPart(new("Q1", "npn-cbe") { Footprint = "TO-92", Nets = Nets(("1", "COLLECTOR"), ("2", "BASE"), ("3", "EMITTER")) })
            .AssignDefinition(["Q1"], "npn-ebc");

        Assert.Equal("COLLECTOR", design.Connect().Netlist.NetOf(new("Q1", "3")));
        Assert.Equal("TO-92", design.Parts["Q1"].BoardPlacement!.Footprint.Name);
    }

    [Fact]
    public void A_kind_with_fewer_pins_takes_the_others_off_the_board()
    {
        var design = Design.Empty
            .AddPart(new("J1", "generic-3") { Nets = Nets(("1", "A"), ("2", "B"), ("3", "C")) })
            .SetNoConnects("J1", ["3"])
            .UpdateBoard()
            .AssignDefinition(["J1"], "generic-2");

        Assert.Equal(["A", "B"], design.Board.Islands.Keys);
        Assert.Empty(design.Parts["J1"].NoConnects);
    }

    private static Dictionary<string, string> Nets(params (string Pin, string Net)[] nets) =>
        nets.ToDictionary(net => net.Pin, net => net.Net);

    private static void Refuses(string because, Func<Design> edit) =>
        Assert.Contains(because, Assert.Throws<DomainException>(edit).Message, StringComparison.Ordinal);
}
