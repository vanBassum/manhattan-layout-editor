using System.Text.Json.Nodes;
using Manhattan.Domain.Model;
using Manhattan.Domain.Netlists;

namespace Manhattan.Domain.Commands;

/// <summary>
/// The one register of commands that REST, the hub and MCP all run through (main plan §5.2).
/// </summary>
public static class CommandCatalog
{
    /// <summary>
    /// Runs the commands in order, each on the project the previous one made. Throws a
    /// <see cref="DomainException"/> carrying the index of the command that failed; nothing is kept then.
    /// </summary>
    public static CommandOutcome Execute(Project project, IReadOnlyList<ProjectCommand> commands, CommandContext context)
    {
        var results = new List<JsonNode?>(commands.Count);
        for (var index = 0; index < commands.Count; index++)
        {
            try
            {
                (project, var result) = ExecuteOne(project, commands[index], context);
                results.Add(result);
            }
            catch (DomainException e) when (e.CommandIndex is null)
            {
                throw new DomainException(e.Message) { CommandIndex = index };
            }
        }
        return new CommandOutcome(project, results);
    }

    static (Project Project, JsonNode? Result) ExecuteOne(Project project, ProjectCommand command, CommandContext context) =>
        command switch
        {
            SetValuesCommand c => SetValues(project, c),
            _ => throw new DomainException($"not implemented: {TypeName(command)}"),
        };

    /// <summary>set_values: every part's value afterwards, as the editor reports them back.</summary>
    static (Project, JsonNode?) SetValues(Project project, SetValuesCommand command)
    {
        var netlist = NetlistHelpers.WithValues(project.Netlist, command.Values);
        var components = new JsonArray();
        foreach (var component in netlist.Components)
            components.Add(new JsonObject { ["ref"] = component.Ref, ["value"] = component.Value });
        return (project with { Netlist = netlist }, new JsonObject { ["components"] = components });
    }

    static string TypeName(ProjectCommand command) =>
        CommandJsonContext.Default.ProjectCommand.PolymorphismOptions!.DerivedTypes
            .Single(d => d.DerivedType == command.GetType()).TypeDiscriminator!.ToString()!;
}
