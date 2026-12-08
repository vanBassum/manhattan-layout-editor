namespace Manhattan.Domain.Model;

/// <param name="Rotation">A multiple of 90 degrees.</param>
/// <param name="Mirrored">Mirrored left to right before rotating; null means not mirrored.</param>
/// <param name="TextOffset">Top-left of the reference and value text relative to X/Y, unrotated; null means the symbol's own spot.</param>
public sealed record SchematicPlacement(
    string Ref,
    double X,
    double Y,
    double Rotation,
    bool? Mirrored = null,
    Point? TextOffset = null);

public sealed record Wire(double X1, double Y1, double X2, double Y2);

/// <param name="Symbol">"net", "ground", "power" or "terminal"; kept as text, like the editor does.</param>
/// <param name="Rotation">Degrees clockwise, a multiple of 90; null means 0.</param>
public sealed record NetLabel(double X, double Y, string Name, string Symbol, double? Rotation = null);

/// <param name="Placements">One per component, in netlist order.</param>
public sealed record Schematic(
    IReadOnlyList<SchematicPlacement> Placements,
    IReadOnlyList<Wire> Wires,
    IReadOnlyList<NetLabel> Labels);
