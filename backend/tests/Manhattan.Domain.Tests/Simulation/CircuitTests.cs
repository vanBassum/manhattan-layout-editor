using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class CircuitTests
{
    private static readonly SpiceModel Npn = SpiceModel.Parse(".model X NPN(IS=1f)", "Test");

    private static Design Add(Design design, string reference, string component, string value, params string[] nets) =>
        design.AddPart(new(reference, component)
        {
            Value = value,
            Nets = nets.Index().Where(net => net.Item.Length > 0).ToDictionary(net => $"{net.Index + 1}", net => net.Item),
        });

    private static readonly Design Divider =
        Add(Add(Design.Empty, "R1", "resistor", "3k", "IN", "OUT"), "R2", "resistor", "1k", "OUT", "GND").SetSource("IN", 12);

    /// <param name="from">The pin and its net, as "R1.1 IN".</param>
    private static Resistor Resistor(string name, string from, string to, double ohms)
    {
        static Terminal At(string text) => text.Split('.', ' ') is [var part, var pin, var net] ? new(new(part, pin), net) : default;
        return new(name, At(from), At(to), ohms);
    }

    private static List<string> Gaps(Design design) => [.. new Circuit(design).Gaps.Select(gap => $"{gap.Kind} {gap.Subject}: {gap.Message}")];

    [Fact]
    public void A_complete_circuit_has_its_elements_between_nets()
    {
        var circuit = new Circuit(Divider);

        Assert.Empty(circuit.Gaps);
        Assert.Equal(["IN", "OUT"], circuit.Nets);
        Assert.Equal([Resistor("R1", "R1.1 IN", "R1.2 OUT", 3000), Resistor("R2", "R2.1 OUT", "R2.2 GND", 1000)], circuit.Elements);
        Assert.Equal([new("IN", SupplyKind.Voltage, 12, "IN", "GND")], circuit.Supplies);
    }

    [Fact]
    public void A_trimmer_is_two_resistors_that_meet_at_its_wiper()
    {
        var design = Add(Design.Empty, "RV1", "trimmer", "10k", "A", "W", "GND").SetSource("A", 1);

        Assert.Equal(["Trimmer RV1: The position of RV1 is not set."], Gaps(design));
        Assert.Equal(
            [Resistor("RV1.1-2", "RV1.1 A", "RV1.2 W", 2500), Resistor("RV1.2-3", "RV1.2 W", "RV1.3 GND", 7500)],
            new Circuit(design.SetTrimmer("RV1", 25)).Elements);
        Assert.Equal(1e-3, new Circuit(design.SetTrimmer("RV1", 0)).Elements.OfType<Resistor>().First().Ohms);
    }

    [Fact]
    public void Says_everything_that_is_missing_at_once()
    {
        var design = Add(Divider.SetValue("R1", "lots").SetValue("R2", ""), "Q1", "npn-cbe", "BC546", "IN", "OUT", "GND");
        design = Add(design, "Q2", "npn-cbe", "BC546", "IN", "OUT", "GND");

        Assert.Equal(
            [
                "Model BC546: There is no model for BC546.",
                "Value R1: The value \"lots\" of R1 cannot be used. Write it as 10k.",
                "Value R2: R2 has no value. Give it one, such as 10k.",
            ],
            Gaps(design));
        Assert.Contains("is that of an NPN, but D1 is a diode", Gaps(Add(Divider, "D1", "diode", "X", "GND", "OUT").SetModel("X", Npn))[0], StringComparison.Ordinal);
    }

    [Fact]
    public void An_inductor_needs_something_that_limits_its_direct_current()
    {
        var acrossTheSource = Add(Divider, "L1", "inductor", "10mH", "IN", "GND");
        Assert.Equal(
            ["Schematic L1: Nothing limits the direct current through L1: it is in a loop of only inductors and supplies. Put its resistance in series."],
            Gaps(acrossTheSource));

        var inSeries = Add(Add(Divider, "L1", "inductor", "10mH", "OUT", "X"), "R3", "resistor", "1", "X", "GND");
        Assert.Empty(Gaps(inSeries));
        Assert.StartsWith("Schematic L2", Assert.Single(Gaps(Add(inSeries, "L2", "inductor", "1uH", "X", "OUT"))), StringComparison.Ordinal);
    }

    [Fact]
    public void A_net_behind_a_capacitor_floats_until_it_gets_a_supply()
    {
        var design = Add(Divider, "C1", "capacitor", "2.2uF", "VIN", "OUT");

        Assert.Equal(["Bench VIN: No direct current can reach VIN. Connect a supply to it, such as 0 V."], Gaps(design));
        Assert.Empty(Gaps(design.SetSource("VIN", 0)));

        // A current source does not say what the voltage is either.
        Assert.Single(Gaps(Add(Divider, "I1", "current-source", "1mA", "GND", "X")));
        Assert.Empty(Gaps(Add(Divider, "Q1", "npn-cbe", "X", "OUT", "B", "GND").SetModel("X", Npn)));
    }

    [Fact]
    public void A_mistake_in_the_schematic_comes_before_anything_else()
    {
        Assert.Equal(["Schematic : There are no parts to measure."], Gaps(Design.Empty));
        Assert.Equal(["Schematic R3: R3.2 is connected to nothing."], Gaps(Add(Divider, "R3", "resistor", "1k", "X", "")));
        Assert.Contains(
            "Nothing is connected to ground",
            Gaps(Add(Design.Empty, "R1", "resistor", "1k", "A", "B"))[0],
            StringComparison.Ordinal);
        Assert.Equal(
            ["Schematic : Everything is connected to ground, so there is nothing to measure."],
            Gaps(Add(Design.Empty, "R1", "resistor", "1k", "GND", "GND")));
        Assert.Equal(
            ["Bench IN: IN is connected to IN, but no part is on that net."],
            Gaps(Divider.RemoveParts(["R1"])));
    }

    [Fact]
    public void A_pin_that_is_left_open_on_purpose_has_a_net_of_its_own()
    {
        var design = Add(Divider, "RV1", "trimmer", "1k", "OUT", "GND", "").SetNoConnects("RV1", ["3"]).SetTrimmer("RV1", 50);

        Assert.Empty(Gaps(design));
        Assert.Contains("RV1.3", new Circuit(design).Nets);
    }

    [Fact]
    public void A_part_of_which_nobody_said_what_it_does_is_not_left_out_silently()
    {
        var design = Add(Divider, "J1", "generic-2", "", "OUT", "GND");
        Assert.Equal(["Behavior J1: J1 is a Generic 2-pin component, and it is not known what that does in a circuit."], Gaps(design));

        var connector = design.Library["generic-2"];
        var known = design.SaveDefinition(new(
            connector.Id, connector.Name, connector.Pins, connector.Symbol, connector.Footprints, Behavior.None));
        Assert.Empty(Gaps(known));
    }
}
