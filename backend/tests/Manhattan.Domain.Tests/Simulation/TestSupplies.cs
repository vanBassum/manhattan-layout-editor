using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

internal static class TestSupplies
{
    /// <summary>A voltage supply between a net and ground, called after the net.</summary>
    public static Design SetSource(this Design design, string net, double volts) =>
        design.SetSupply(new(net, SupplyKind.Voltage, volts, net, "GND"));
}
