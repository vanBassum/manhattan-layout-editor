using System.Text.Json.Serialization;

namespace Manhattan.Domain.Model;

/// <summary>
/// Schematic wiring in a selection: wires and labels by their index in the schematic, and wire ends by
/// position. Only the schematic uses it.
/// </summary>
public sealed record WiringSelection(IReadOnlyList<int> Wires, IReadOnlyList<int> Labels, IReadOnlyList<Point> Points);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(IslandSelection), "island")]
[JsonDerivedType(typeof(PartSelection), "part")]
[JsonDerivedType(typeof(MultiSelection), "multi")]
public abstract record Selection;

public sealed record IslandSelection(string Net, int RectIndex) : Selection;

public sealed record PartSelection(string Ref) : Selection;

/// <summary>Two or more items, or any wiring; a single part or island is one of the other kinds.</summary>
public sealed record MultiSelection(IReadOnlyList<string> Refs, IReadOnlyList<string> Nets, WiringSelection? Wiring = null) : Selection;
