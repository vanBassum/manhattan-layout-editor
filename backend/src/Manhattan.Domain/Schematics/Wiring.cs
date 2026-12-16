using System.Collections.Immutable;

namespace Manhattan.Domain.Schematics;

/// <summary>What is drawn between the symbols of the schematic.</summary>
public sealed record Wiring(ImmutableArray<Wire> Wires, ImmutableArray<NetLabel> Labels)
{
    public static Wiring Empty { get; } = new([], []);
}
