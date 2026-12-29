using System.Numerics;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

/// <summary>The second pins of R1, R2 and R3 are at (2, 0), (2, 10) and (2, 20). R1 gives 3 A there; R2 takes 1 A and R3 2 A.</summary>
public sealed class WireCurrentsTests
{
    private static readonly Design Parts = Design.Empty
        .AddPart(new("R1", "resistor") { Position = new(0, 0) })
        .AddPart(new("R2", "resistor") { Position = new(0, 10) })
        .AddPart(new("R3", "resistor") { Position = new(0, 20) });

    private static readonly Dictionary<PinId, Complex> Amps = new() { [new("R1", "2")] = -3, [new("R2", "2")] = 1, [new("R3", "2")] = 2 };

    private static string[] Currents(Design design) =>
        [.. WireCurrents.Of(design, Amps).Select(stretch => stretch.Current).OfType<WireCurrent>().OrderBy(current => current.From).Select(current => $"{current.From} > {current.To}: {current.Amps}")];

    private static Design Wired(params (int X, int Y)[][] lines) =>
        Parts.SetWires(lines.SelectMany(line => Wire.Along([.. line.Select(point => new GridPoint(point.X, point.Y))])));

    [Fact]
    public void A_current_divides_where_a_pin_takes_its_share()
    {
        Assert.Equal(["(2, 0) > (2, 10): 3", "(2, 10) > (2, 20): 2"], Currents(Wired([(2, 0), (2, 20)])));
    }

    [Fact]
    public void Signals_that_are_out_of_step_add_up_with_their_phase()
    {
        var amps = new Dictionary<PinId, Complex> { [new("R1", "2")] = new(-3, -4), [new("R2", "2")] = 3, [new("R3", "2")] = new(0, 4) };

        var currents = WireCurrents.Of(Wired([(2, 0), (2, 20)]), amps).Select(stretch => stretch.Current!.Amps);

        Assert.Equal([4, 5], currents.Order());
    }

    [Fact]
    public void Around_corners_it_is_one_current_on_the_longest_piece()
    {
        var design = Wired([(2, 0), (6, 0), (6, 10), (2, 10)], [(2, 10), (2, 20)]);

        Assert.Equal(["(2, 10) > (2, 20): 2", "(6, 0) > (6, 10): 3"], Currents(design));
    }

    [Fact]
    public void A_stretch_is_all_wire_up_to_a_branch()
    {
        var stretches = WireCurrents.Of(Wired([(2, 0), (6, 0), (6, 10), (2, 10)], [(2, 10), (2, 20)]), Amps);

        Assert.Equal([1, 3], stretches.Select(stretch => stretch.Pieces.Count).Order());
    }

    [Fact]
    public void A_pin_that_a_wire_passes_does_not_have_its_current()
    {
        var stretches = WireCurrents.Of(Wired([(2, 0), (2, 20)]), Amps);

        // R2 is halfway, so what runs on either side of it is not what it takes.
        Assert.Equal(["R1.2", "R3.2"], stretches.SelectMany(stretch => stretch.Series).Select(pin => pin.ToString()).Order());
    }

    [Fact]
    public void In_a_loop_it_is_not_known_how_a_current_divides()
    {
        Assert.Equal(["(2, 10) > (2, 20): 2"], Currents(Wired([(2, 0), (2, 20)], [(2, 0), (6, 0), (6, 10), (2, 10)])));
    }

    [Fact]
    public void A_current_goes_on_at_the_same_label_elsewhere()
    {
        var design = Wired([(2, 0), (6, 0)], [(2, 10), (2, 20)], [(2, 10), (6, 10)]).SetLabels([new(new(6, 0), "OUT"), new(new(6, 10), "OUT")]);

        Assert.Equal(["(2, 0) > (6, 0): 3", "(2, 10) > (2, 20): 2", "(6, 10) > (2, 10): 3"], Currents(design));
    }

    [Fact]
    public void Between_two_labels_of_one_net_it_is_not_known()
    {
        var design = Wired([(2, 0), (2, 20)]).SetLabels([new(new(2, 3), "GND"), new(new(2, 7), "GND")]);

        Assert.Equal(["(2, 0) > (2, 3): 3", "(2, 7) > (2, 10): 3", "(2, 10) > (2, 20): 2"], Currents(design));
    }

    [Fact]
    public void A_supply_delivers_at_the_label_of_its_net()
    {
        var design = Wired([(2, 10), (2, 20)], [(2, 10), (6, 10)]).SetLabels([new(new(6, 10), "IN"), new(new(50, 50), "GND")]).SetSource("IN", 5);

        Assert.Equal(["(2, 10) > (2, 20): 2", "(6, 10) > (2, 10): 3"], Currents(design));
    }

    [Fact]
    public void A_supply_on_the_bench_delivers_at_its_terminals_whichever_way_the_wire_is_drawn()
    {
        // Both wires are drawn from the pin to the terminal.
        var design = Wired([(2, 0), (6, 0)], [(2, 20), (6, 20)])
            .SetLabels([new(new(6, 0), "C", LabelStyle.Terminal), new(new(6, 20), "E", LabelStyle.Terminal)])
            .SetSupply(new("V1", SupplyKind.Voltage, 5, "C", "E"));

        Assert.Equal(["(2, 0) > (6, 0): 3", "(6, 20) > (2, 20): 2"], Currents(design));
    }

    [Fact]
    public void A_wire_to_a_label_that_leads_nowhere_has_no_current()
    {
        var design = Wired([(2, 0), (2, 20)], [(2, 10), (6, 10)]).SetLabels([new(new(6, 10), "OUT")]);

        Assert.Contains(Currents(design), current => current.EndsWith(": 0", StringComparison.Ordinal));
        Assert.Equal(3, Currents(design).Length);
    }
}
