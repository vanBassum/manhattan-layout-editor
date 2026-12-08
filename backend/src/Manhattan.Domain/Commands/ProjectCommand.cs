using System.Text.Json;
using System.Text.Json.Serialization;
using Manhattan.Domain.Model;
using Manhattan.Domain.Netlists;

namespace Manhattan.Domain.Commands;

// The agent commands that change a project (agentDispatch.ts), with the fields of their tool arguments
// (main plan §5.2). Every field is nullable, so a missing or null field reaches the domain, which answers
// with the editor's error text. A field of the wrong JSON type fails earlier, in System.Text.Json, with
// another text: an accepted difference (main plan §11.2 #15). A field that is a patch, where null and
// missing mean different things, is a JsonElement: ValueKind Undefined when missing.

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(MoveComponentCommand), "move_component")]
[JsonDerivedType(typeof(SetLeadEndCommand), "set_lead_end")]
[JsonDerivedType(typeof(ResetLeadsCommand), "reset_leads")]
[JsonDerivedType(typeof(SetIslandCommand), "set_island")]
[JsonDerivedType(typeof(MoveIslandCommand), "move_island")]
[JsonDerivedType(typeof(SetResistorFootprintCommand), "set_resistor_footprint")]
[JsonDerivedType(typeof(SetFootprintCommand), "set_footprint")]
[JsonDerivedType(typeof(SetSchematicCommand), "set_schematic")]
[JsonDerivedType(typeof(SetWiresCommand), "set_wires")]
[JsonDerivedType(typeof(SetLabelsCommand), "set_labels")]
[JsonDerivedType(typeof(UpdatePcbCommand), "update_pcb")]
[JsonDerivedType(typeof(SetDefinitionCommand), "set_definition")]
[JsonDerivedType(typeof(AssignDefinitionCommand), "assign_definition")]
[JsonDerivedType(typeof(SetValuesCommand), "set_values")]
[JsonDerivedType(typeof(SetSimulationCommand), "set_simulation")]
[JsonDerivedType(typeof(AddComponentCommand), "add_component")]
public abstract record ProjectCommand;

/// <summary>Moves and/or rotates a part; a missing field keeps its value.</summary>
public sealed record MoveComponentCommand(string? Ref, double? X = null, double? Y = null, double? Rotation = null) : ProjectCommand;

/// <summary>Bends a lead so it ends at X/Y (board coordinates).</summary>
public sealed record SetLeadEndCommand(string? Ref, string? Pin, double? X, double? Y) : ProjectCommand;

public sealed record ResetLeadsCommand(string? Ref) : ProjectCommand;

/// <summary>Replaces the rectangles of a net's island.</summary>
public sealed record SetIslandCommand(string? Net, IReadOnlyList<Rect>? Rects) : ProjectCommand;

public sealed record MoveIslandCommand(string? Net, double? Dx, double? Dy) : ProjectCommand;

/// <param name="Footprint">"through-hole" or "1206".</param>
public sealed record SetResistorFootprintCommand(string? Footprint) : ProjectCommand;

/// <param name="Footprint">The footprint to build the parts with; JSON null clears the choice.</param>
public sealed record SetFootprintCommand(IReadOnlyList<string>? Refs, JsonElement Footprint) : ProjectCommand;

public sealed record SchematicPlacementArgs(string? Ref, double? X, double? Y, double? Rotation = null, bool? Mirrored = null);

public sealed record SetSchematicCommand(IReadOnlyList<SchematicPlacementArgs>? Placements) : ProjectCommand;

/// <param name="Wires">Polylines of [x, y] points.</param>
public sealed record SetWiresCommand(IReadOnlyList<IReadOnlyList<IReadOnlyList<double>>>? Wires) : ProjectCommand;

/// <param name="Symbol">"net", "ground", "power" or "terminal"; missing means "net".</param>
public sealed record LabelArgs(double? X, double? Y, string? Name, string? Symbol = null, double? Rotation = null);

public sealed record SetLabelsCommand(IReadOnlyList<LabelArgs>? Labels) : ProjectCommand;

/// <summary>Takes the schematic's nets over to the PCB.</summary>
public sealed record UpdatePcbCommand : ProjectCommand;

/// <param name="Definition">A component definition, checked as the editor checks one (checkedDefinition).</param>
public sealed record SetDefinitionCommand(string? Id, JsonElement Definition) : ProjectCommand;

public sealed record AssignDefinitionCommand(IReadOnlyList<string>? Refs, string? Definition) : ProjectCommand;

public sealed record SetValuesCommand(IReadOnlyList<RefValue>? Values) : ProjectCommand;

/// <param name="Sources">Replaces the list when present.</param>
/// <param name="Models">Merged by part value; a null value removes one.</param>
/// <param name="Trimmers">Merged by ref; a null value removes one.</param>
public sealed record SetSimulationCommand(JsonElement Sources, JsonElement Models, JsonElement Trimmers) : ProjectCommand;

public sealed record PinArgs(string? Number, string? Net = null);

public sealed record AddComponentCommand(
    string? Ref,
    string? Value = null,
    string? Footprint = null,
    string? Definition = null,
    IReadOnlyList<PinArgs>? Pins = null,
    double? X = null,
    double? Y = null,
    double? Rotation = null,
    bool? Mirrored = null) : ProjectCommand;
