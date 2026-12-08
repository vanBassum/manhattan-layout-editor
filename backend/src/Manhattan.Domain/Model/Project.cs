using System.Text.Json.Serialization;

namespace Manhattan.Domain.Model;

/// <param name="BuildStyle">How the copper is made: "knife" or "manhattan".</param>
public sealed record Settings(double Snap, double Isolation, string BuildStyle);

/// <summary>
/// A project; its name is its file's. JsonPropertyOrder gives the canonical key order of the project file
/// (parallelle-werkpakketten.md §3.7: the order the editor writes for a project fresh from a netlist import).
/// The optional fields come last in the constructor because only a parameter with a default may be missing
/// when System.Text.Json reads.
/// </summary>
/// <param name="Guid">Given once at creation and kept through renames and saves.</param>
/// <param name="Definitions">The project's component definitions, keyed by the id in each component's Definition.</param>
/// <param name="Simulation">Null until the user sets up a simulation.</param>
public sealed record Project(
    [property: JsonPropertyOrder(0)] string Guid,
    [property: JsonPropertyOrder(1)] Netlist Netlist,
    [property: JsonPropertyOrder(2)] Layout Layout,
    [property: JsonPropertyOrder(4)] Settings Settings,
    [property: JsonPropertyOrder(6)] Schematic Schematic,
    [property: JsonPropertyOrder(3)] OrderedDictionary<string, ComponentDefinition>? Definitions = null,
    [property: JsonPropertyOrder(5)] Simulation? Simulation = null);

/// <summary>A project with its netlist built, as checks and agent edits read it.</summary>
public sealed record BuiltProject(Project Project, BuiltNetlist Netlist);
