using System.Text.Json;
using Manhattan.Domain.Commands;
using Manhattan.Domain.Documents;
using Manhattan.Domain.Model;

namespace Manhattan.Domain.Tests.Commands;

public class CommandCatalogTests
{
    static readonly CommandContext Context = new(() => new Guid("00000000-0000-4000-8000-000000000001"), DateTimeOffset.UnixEpoch);

    static Project Sziklai() =>
        ProjectDocument.FromFile(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Documents", "CanonicalJsonCases", "sziklai.json")));

    static IReadOnlyList<ProjectCommand> Parse(string json) =>
        JsonSerializer.Deserialize(json, CommandJsonContext.Default.CommandBatch)!.Commands;

    [Fact]
    public void Set_values_changes_the_values_and_reports_every_part()
    {
        var project = Sziklai();
        var commands = Parse("""{"dryRun":false,"commands":[{"type":"set_values","values":[{"ref":"Q1","value":" BD139 "}]}]}""");

        var outcome = CommandCatalog.Execute(project, commands, Context);

        Assert.Equal("BD139", outcome.Project.Netlist.Components.Single(c => c.Ref == "Q1").Value);
        var reported = outcome.Results.Single()!["components"]!.AsArray();
        Assert.Equal(project.Netlist.Components.Count, reported.Count);
        Assert.Equal("""{"ref":"Q1","value":"BD139"}""", reported.Single(c => c!["ref"]!.GetValue<string>() == "Q1")!.ToJsonString());
    }

    [Theory]
    [InlineData("""{"type":"set_values"}""", "\"values\" must be an array")]
    [InlineData("""{"type":"set_values","values":null}""", "\"values\" must be an array")]
    [InlineData("""{"type":"set_values","values":[{"ref":"R99","value":"1k"}]}""", "Unknown component \"R99\"")]
    [InlineData("""{"type":"set_values","values":[{"value":"1k"}]}""", "Unknown component \"undefined\"")]
    [InlineData("""{"type":"set_values","values":[{"ref":"Q1"}]}""", "Q1: value must be a string")]
    [InlineData("""{"type":"set_values","values":[{"ref":"Q1","value":null}]}""", "Q1: value must be a string")]
    public void Set_values_gives_the_editor_error_texts(string command, string message)
    {
        var commands = Parse($$"""{"commands":[{{command}}]}""");

        var error = Assert.Throws<DomainException>(() => CommandCatalog.Execute(Sziklai(), commands, Context));

        Assert.Equal(message, error.Message);
        Assert.Equal(0, error.CommandIndex);
    }

    [Fact]
    public void A_failing_command_reports_its_index()
    {
        var commands = Parse("""
            {"commands":[
              {"type":"set_values","values":[]},
              {"type":"move_component","ref":"Q1","x":1}
            ]}
            """);

        var error = Assert.Throws<DomainException>(() => CommandCatalog.Execute(Sziklai(), commands, Context));

        Assert.Equal("not implemented: move_component", error.Message);
        Assert.Equal(1, error.CommandIndex);
    }

    [Fact]
    public void Every_agent_command_has_a_type()
    {
        string[] types =
        [
            "move_component", "set_lead_end", "reset_leads", "set_island", "move_island", "set_resistor_footprint",
            "set_footprint", "set_schematic", "set_wires", "set_labels", "update_pcb", "set_definition",
            "assign_definition", "set_values", "set_simulation", "add_component",
        ];

        var registered = CommandJsonContext.Default.ProjectCommand.PolymorphismOptions!.DerivedTypes.Select(d => d.TypeDiscriminator!.ToString());

        Assert.Equal(types.Order(StringComparer.Ordinal), registered.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void A_patch_field_tells_missing_from_null()
    {
        var commands = Parse("""{"commands":[{"type":"set_simulation","models":null},{"type":"set_footprint","refs":["R1"],"footprint":null}]}""");

        var simulation = Assert.IsType<SetSimulationCommand>(commands[0]);
        Assert.Equal(JsonValueKind.Null, simulation.Models.ValueKind);
        Assert.Equal(JsonValueKind.Undefined, simulation.Trimmers.ValueKind);
        Assert.Equal(JsonValueKind.Null, Assert.IsType<SetFootprintCommand>(commands[1]).Footprint.ValueKind);
    }

    [Fact]
    public void An_unknown_command_type_is_rejected()
    {
        Assert.ThrowsAny<JsonException>(() => Parse("""{"commands":[{"type":"format_disk"}]}"""));
    }
}
