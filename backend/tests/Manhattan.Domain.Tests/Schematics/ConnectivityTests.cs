using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Schematics;

/// <summary>R1 has its pins at (-2, 0) and (2, 0), R2 at (-2, 10) and (2, 10).</summary>
public sealed class ConnectivityTests
{
    private static readonly Design TwoResistors = Design.Empty
        .AddPart(new("R1", "resistor") { Position = new(0, 0) })
        .AddPart(new("R2", "resistor") { Position = new(0, 10) });

    [Fact]
    public void A_wire_connects_the_pins_at_its_ends_and_the_net_is_called_after_the_first()
    {
        var connectivity = TwoResistors.SetWires([new(new(2, 0), new(2, 10))]).Connect();

        var net = Assert.Single(connectivity.Netlist.Nets);
        Assert.Equal("R1.2", net.Key);
        Assert.Equal([new("R1", "2"), new("R2", "2")], net.Value);
        Assert.Null(connectivity.Netlist.NetOf(new("R1", "1")));
    }

    [Fact]
    public void A_wire_that_ends_on_another_is_connected_and_one_that_crosses_is_not()
    {
        Wire vertical = new(new(2, 0), new(2, 10));

        var joined = TwoResistors.SetWires([vertical, new(new(2, 5), new(-2, 5)), new(new(-2, 5), new(-2, 0))]).Connect();
        Assert.Equal(new PinId[] { new("R1", "1"), new("R1", "2"), new("R2", "2") }, Assert.Single(joined.Netlist.Nets).Value);
        Assert.Equal([new(2, 5)], joined.Junctions);

        Wire crossing = new(new(-5, 5), new(5, 5));
        var crossed = TwoResistors.SetWires([vertical, crossing]).Connect();
        Assert.Equal(2, Assert.Single(crossed.Netlist.Nets).Value.Length);
        Assert.Empty(crossed.Junctions);
        Assert.Null(crossed.NetOf(crossing));
    }

    [Fact]
    public void Labels_with_the_same_name_are_one_net()
    {
        var netlist = TwoResistors.SetLabels([new(new(-2, 0), "IN"), new(new(2, 10), "IN"), new(new(2, 0), "OUT")]).Connect().Netlist;

        Assert.Equal(["IN", "OUT"], netlist.Nets.Keys);
        Assert.Equal([new("R1", "1"), new("R2", "2")], netlist.Nets["IN"]);
    }

    [Fact]
    public void A_net_with_two_names_is_a_short_and_gets_the_first_everywhere()
    {
        var connectivity = TwoResistors
            .SetWires([new(new(2, 0), new(2, 10))])
            .SetLabels([new(new(2, 0), "VCC"), new(new(2, 10), "GND"), new(new(-2, 10), "VCC")])
            .Connect();

        Assert.Equal(["GND", "VCC"], Assert.Single(connectivity.Shorts));
        Assert.Equal(3, Assert.Single(connectivity.Netlist.Nets).Value.Length);
        Assert.Equal("GND", connectivity.Netlist.NetOf(new("R2", "1")));
    }

    [Fact]
    public void Reports_what_is_probably_not_meant()
    {
        var problems = TwoResistors
            .SetWires([new(new(2, 0), new(2, 4))])
            .SetLabels([new(new(-2, 0), "A"), new(new(2, 10), "B"), new(new(50, 50), "C")])
            .SetNoConnects("R2", ["1", "2"])
            .CheckSchematic();

        Assert.Equal(
            [
                "R1.2 is connected to nothing.",
                "R2.2 is marked as not connected, but is on B.",
                "The wire end at (2, 4) connects to nothing.",
                "The label C at (50, 50) is on no wire or pin.",
            ],
            problems.Select(problem => problem.Message));
    }

    [Theory]
    [InlineData("gnd", LabelStyle.Ground)]
    [InlineData("0", LabelStyle.Ground)]
    [InlineData("VCC", LabelStyle.Power)]
    [InlineData("+12V", LabelStyle.Power)]
    [InlineData("3.3V", LabelStyle.Power)]
    [InlineData("OUT", LabelStyle.Name)]
    public void A_label_looks_like_what_its_name_suggests(string name, LabelStyle style) =>
        Assert.Equal(style, new NetLabel(default, name).Style);

    [Fact]
    public void A_wire_is_horizontal_or_vertical() =>
        Assert.Throws<DomainException>(() => new Wire(new(0, 0), new(1, 1)));
}
