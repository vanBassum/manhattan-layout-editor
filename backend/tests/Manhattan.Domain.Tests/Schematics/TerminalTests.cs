using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Schematics;

/// <summary>R1 has its pins at (-2, 0) and (2, 0).</summary>
public sealed class TerminalTests
{
    private static readonly Design Resistor = Design.Empty
        .AddPart(new("R1", "resistor") { Position = new(0, 0) });

    private static NetLabel Terminal(int x, string name) => new(new(x, 0), name, LabelStyle.Terminal);

    [Fact]
    public void A_terminal_names_the_net_it_is_on_so_the_bench_can_connect_to_it_by_that_name()
    {
        var design = Resistor.SetLabels([Terminal(-2, "IN"), Terminal(2, "OUT")]);

        Assert.Equal("IN", design.Connect().Netlist.NetOf(new("R1", "1")));
        Assert.Equal("OUT", design.Connect().Netlist.NetOf(new("R1", "2")));
    }

    [Fact]
    public void No_two_terminals_have_the_same_name()
    {
        var error = Assert.Throws<DomainException>(() => Resistor.SetLabels([Terminal(-2, "IN"), Terminal(2, "IN")]));

        Assert.StartsWith("There is already a terminal IN.", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void A_terminal_and_another_label_may_share_a_name_as_they_are_one_net()
    {
        var design = Resistor.SetLabels([Terminal(-2, "IN"), new(new(2, 0), "IN")]);

        Assert.Equal(2, design.Wiring.Labels.Length);
    }

    [Fact]
    public void A_design_that_has_two_terminals_of_one_name_already_can_still_be_changed()
    {
        // As it was stored before the rule.
        var twice = Design.Restore(
            Resistor.Library.Values,
            Resistor.Parts.Values,
            Resistor.Wiring with { Labels = [Terminal(-2, "IN"), Terminal(2, "IN")] },
            Resistor.Board,
            Resistor.Bench,
            []);

        var changed = twice.SetLabels([.. twice.Wiring.Labels, new(new(5, 5), "GND")]);

        Assert.Equal(3, changed.Wiring.Labels.Length);
    }
}
