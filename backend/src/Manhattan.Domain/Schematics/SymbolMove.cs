namespace Manhattan.Domain.Schematics;

/// <summary>Where a part's symbol goes.</summary>
/// <param name="Orientation">Left out: as it is.</param>
public sealed record SymbolMove(string Reference, GridPoint Position, Orientation? Orientation = null);
