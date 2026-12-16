using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Schematics;

/// <summary>R1 has its pins at (-2, 0) and (2, 0), R2 at (8, 0) and (12, 0), with a wire between them.</summary>
public sealed class SymbolMoveTests
{
    private static readonly Design Connected = Design.Empty
        .AddPart(new("R1", "resistor") { Position = new(0, 0) })
        .AddPart(new("R2", "resistor") { Position = new(10, 0) })
        .SetWires([new(new(2, 0), new(8, 0))]);

    [Fact]
    public void A_wire_stretches_when_its_pin_moves_along_it() =>
        Assert.Equal([new(new(2, 0), new(11, 0))], Move(Connected, "R2", new(13, 0)).Wiring.Wires);

    [Fact]
    public void A_wire_bends_one_step_before_a_pin_that_moves_aside() =>
        Assert.Equal(
            [new(new(2, 0), new(7, 0)), new(new(7, 0), new(7, 4)), new(new(7, 4), new(8, 4))],
            Move(Connected, "R2", new(10, 4)).Wiring.Wires.OrderBy(wire => wire.Start));

    [Fact]
    public void Wiring_between_parts_that_move_together_moves_as_a_whole()
    {
        var design = Connected.SetLabels([new(new(5, 0), "MID")]);

        var moved = design.MoveSymbols(new("R1", new(0, 3)), new("R2", new(10, 3)));

        Assert.Equal([new(new(2, 3), new(8, 3))], moved.Wiring.Wires);
        Assert.Equal(new(5, 3), Assert.Single(moved.Wiring.Labels).Position);
    }

    [Fact]
    public void A_label_on_a_pin_goes_along()
    {
        var moved = Move(Connected.SetLabels([new(new(12, 0), "OUT")]), "R2", new(10, 4));

        Assert.Equal(new(12, 4), Assert.Single(moved.Wiring.Labels).Position);
    }

    [Fact]
    public void A_wire_keeps_pins_connected_that_were_against_each_other()
    {
        var touching = Design.Empty
            .AddPart(new("R1", "resistor") { Position = new(0, 0) })
            .AddPart(new("R2", "resistor") { Position = new(4, 0) });

        Assert.Equal([new(new(2, 0), new(5, 0))], Move(touching, "R2", new(7, 0)).Wiring.Wires);
    }

    [Fact]
    public void A_wire_goes_around_what_it_may_not_touch()
    {
        // The label is where the wire would bend.
        var moved = Move(Connected.SetLabels([new(new(7, 2), "OTHER")]), "R2", new(10, 4));

        Assert.DoesNotContain(moved.Wiring.Wires, wire => wire.Touches(new(7, 2)));
        Assert.Equal(2, moved.Connect().Netlist.Nets["R1.2"].Length);
    }

    [Fact]
    public void A_move_onto_another_net_is_refused()
    {
        var design = Connected.AddPart(new("R3", "resistor") { Position = new(0, 5) });

        Assert.Throws<DomainException>(() => Move(design, "R3", new(4, 0)));
    }

    [Fact]
    public void Placing_a_symbol_leaves_the_wires()
    {
        var placed = Connected.PlaceSymbols(new SymbolMove("R2", new(10, 4)));

        Assert.Equal(Connected.Wiring, placed.Wiring);
        Assert.Contains(placed.CheckSchematic(), problem => problem is WireEndLoose);
    }

    [Fact]
    public void A_symbol_is_mirrored_before_it_is_turned()
    {
        var orientation = new Orientation(Turn.Quarter, Mirrored: true);

        Assert.Equal(new(0, 1), orientation.Apply(new GridPoint(-1, 0)));
        Assert.Equal(Direction.Down, orientation.Apply(Direction.Left));
    }

    private static Design Move(Design design, string reference, GridPoint position) =>
        design.MoveSymbols(new SymbolMove(reference, position));
}
