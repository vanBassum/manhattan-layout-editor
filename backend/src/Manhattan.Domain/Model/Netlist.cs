namespace Manhattan.Domain.Model;

public sealed record Pin(string Number, string Net);

/// <param name="Footprint">Package name as given by the netlist; may be empty.</param>
/// <param name="Definition">Key into the project's definitions; null until withDefinitions picks one.</param>
/// <param name="ChosenFootprint">Footprint chosen in the editor, built instead of <paramref name="Footprint"/>; null: no choice.</param>
public sealed record NetComponent(
    string Ref,
    string Value,
    string Footprint,
    IReadOnlyList<Pin> Pins,
    string? Definition = null,
    string? ChosenFootprint = null);

public sealed record Netlist(IReadOnlyList<NetComponent> Components, IReadOnlyList<string> Nets);

/// <summary>
/// A part as buildNetlist makes it: <paramref name="Footprint"/> is the one it is built with (the chosen
/// one, else the netlist's), and its geometry and symbol come from its definition. Never stored.
/// </summary>
/// <param name="Geometry">The footprint it is built with, holding just the part's pins, in the order of <paramref name="Pins"/>.</param>
public sealed record BuiltComponent(
    string Ref,
    string Value,
    string Footprint,
    IReadOnlyList<Pin> Pins,
    string? Definition,
    FootprintDefinition Geometry,
    SymbolDefinition Symbol);

public sealed record BuiltNetlist(IReadOnlyList<BuiltComponent> Components, IReadOnlyList<string> Nets);
