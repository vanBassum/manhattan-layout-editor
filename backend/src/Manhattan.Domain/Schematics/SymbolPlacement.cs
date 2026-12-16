using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Schematics;

/// <summary>Where a part's symbol is in the schematic.</summary>
public sealed record SymbolPlacement(GridPoint Position, Orientation Orientation = default)
{
    /// <summary>Where the reference and value start, from the symbol's position. Null: where the symbol has them.</summary>
    public Point? TextOffset { get; init; }

    public GridPoint ToSchematic(GridPoint point) => Position + Orientation.Apply(point);
}
