using System.ComponentModel;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

public sealed record ChannelData
{
    [Description("The name of a reading: Ic(Q2), Ib(Q2), Vce(Q2), Vbe(Q2), β(Q2), V(R1), I(R1), P(R1), V1.Voltage or V1.Current of an instrument, or a net such as VOUT for its voltage.")]
    public required string Reading { get; init; }

    [Description("Without its sign, to compare an NPN with a PNP.")]
    public bool IsAbsolute { get; init; }

    internal Channel ToChannel() => new(Reading, IsAbsolute);

    internal static ChannelData Of(Channel channel) => new() { Reading = channel.Reading, IsAbsolute = channel.IsAbsolute };
}
