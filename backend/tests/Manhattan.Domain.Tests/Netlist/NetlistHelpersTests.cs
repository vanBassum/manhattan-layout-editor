using Manhattan.Domain.Model;
using Manhattan.Domain.Netlists;

namespace Manhattan.Domain.Tests.Netlist;

public class NetlistHelpersTests
{
    static Model.Netlist TwoResistors() => new(
        [
            new NetComponent("R1", "10k", "R0805", [new Pin("1", "VCC"), new Pin("2", "OUT")]),
            new NetComponent("R2", "4k7", "R0805", [new Pin("1", "OUT"), new Pin("2", "unconnected-(R2-Pad2)")]),
        ],
        ["VCC", "OUT"]);

    [Theory]
    [InlineData("GND", true)]
    [InlineData("gnd", true)]
    [InlineData("AGND", true)]
    [InlineData("0", true)]
    [InlineData("0V", true)]
    [InlineData("Earth", true)]
    [InlineData("GND\n", false)]
    [InlineData("GND1", false)]
    [InlineData("VCC", false)]
    [InlineData("\u0660", false)]
    public void Ground_nets_are_matched_as_the_editor_matches_them(string net, bool isGround)
    {
        Assert.Equal(isGround, NetlistHelpers.IsGroundNet(net));
    }

    [Fact]
    public void Pins_by_net_keeps_netlist_order_and_leaves_out_unconnected_pins()
    {
        var pins = NetlistHelpers.PinsByNet(TwoResistors());

        Assert.Equal(["VCC", "OUT"], pins.Keys);
        Assert.Equal(["R1.2", "R2.1"], pins["OUT"]);
    }

    [Fact]
    public void With_values_trims_and_lets_the_last_value_win()
    {
        var netlist = NetlistHelpers.WithValues(TwoResistors(), [new RefValue("R2", " 1k "), new RefValue("R2", "\t2k2\u00a0")]);

        Assert.Equal(["10k", "2k2"], netlist.Components.Select(c => c.Value));
    }

    [Fact]
    public void With_values_needs_a_list()
    {
        var error = Assert.Throws<DomainException>(() => NetlistHelpers.WithValues(TwoResistors(), null));
        Assert.Equal("\"values\" must be an array", error.Message);
    }

    [Theory]
    [InlineData("R9", "1k", "Unknown component \"R9\"")]
    [InlineData(null, "1k", "Unknown component \"undefined\"")]
    [InlineData("R1", null, "R1: value must be a string")]
    public void With_values_gives_the_editor_error_texts(string? reference, string? value, string message)
    {
        var error = Assert.Throws<DomainException>(() => NetlistHelpers.WithValues(TwoResistors(), [new RefValue(reference, value)]));
        Assert.Equal(message, error.Message);
    }
}
