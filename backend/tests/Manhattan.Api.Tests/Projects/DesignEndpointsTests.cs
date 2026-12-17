using System.Net;
using System.Text.Json;

namespace Manhattan.Api.Tests.Projects;

public sealed class DesignEndpointsTests(PostgresFixture postgres)
{
    [Theory]
    [InlineData("/edits", """{ "version": 1, "summary": "Nothing" }""", "A field is missing: 'edits'")]
    [InlineData("/edits", """{ "version": 1, "summary": "Nothing", "edits": [null] }""", "is null")]
    [InlineData("/draft", """{ "version": 1 }""", "A field is missing: 'changes'")]
    [InlineData("/draft", """{ "version": 1, "changes": [null] }""", "is null")]
    [InlineData("/undo", "{}", "A field is missing: 'version'")]
    public async Task Says_what_is_missing_in_a_request(string path, string body, string problem)
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        var refused = await project.PostAsync(path, JsonDocument.Parse(body).RootElement);

        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Contains(problem, await ProjectClient.ProblemAsync(refused), StringComparison.Ordinal);
    }

    private static object Resistor(string reference, string value = "") =>
        new { type = "add_part", reference, component = "resistor", value };

    private static object Value(string reference, string value) => new { type = "set_value", reference, value };

    [Fact]
    public async Task Several_edits_are_one_version_and_one_undo()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        var edited = await project.EditAsync(1, Resistor("R1", "10k"), Resistor("R2", "1k"), Value("R2", "2k2"));
        Assert.Equal(2, edited.GetProperty("version").GetInt32());
        Assert.Equal("R1=10k R2=2k2", await project.PartsAsync());

        var undone = await project.ChangeAsync("/undo", 2);
        Assert.Equal(1, undone.GetProperty("version").GetInt32());
        Assert.Equal("", await project.PartsAsync());

        await project.ChangeAsync("/redo", 1);
        Assert.Equal("R1=10k R2=2k2", await project.PartsAsync());
    }

    [Fact]
    public async Task The_history_says_where_undo_and_redo_go()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        async Task<string> StepsAsync()
        {
            var history = await project.GetAsync("/versions");
            return $"{history.GetProperty("undoTo")}<{history.GetProperty("version")}>{history.GetProperty("redoTo")}";
        }

        Assert.Equal("<1>", await StepsAsync());
        await project.EditAsync(1, Resistor("R1"));
        await project.ChangeAsync("/undo", 2);
        await project.EditAsync(1, Resistor("R2"));
        Assert.Equal("1<3>", await StepsAsync());

        // Both 2 and 3 were made from 1. The newest counts, as it does for a redo.
        await project.ChangeAsync("/undo", 3);
        Assert.Equal("<1>3", await StepsAsync());
        Assert.Equal(3, (await project.ChangeAsync("/redo", 1)).GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task One_impossible_edit_leaves_everything_as_it_was()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        var response = await project.TryEditAsync(1, Resistor("R1"), Value("R7", "1k"), Resistor("R2"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(
            "Edit 2 of 3 (set_value): There is no part \"R7\". There are R1. Nothing was changed.",
            await ProjectClient.ProblemAsync(response));
        Assert.Equal("", await project.PartsAsync());
        Assert.Equal(1, (await project.GetAsync("/versions")).GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task A_change_on_an_old_version_is_refused_and_says_what_happened_since()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync(), "Amp");
        await project.EditAsync(1, Resistor("R1", "10k"));
        await project.EditAsync(2, Value("R1", "22k"));

        foreach (var late in new[]
        {
            await project.TryEditAsync(2, Value("R1", "47k")),
            await project.PostAsync("/undo", new { version = 2 }),
            await project.PostAsync("/redo", new { version = 2 }),
            await project.PostAsync("/versions/1/restore", new { version = 2 }),
        })
        {
            Assert.Equal(HttpStatusCode.Conflict, late.StatusCode);
            Assert.StartsWith(
                "\"Amp\" is at version 3, not 2. Changed since: 3 \"Edit of version 2\". Nothing was changed.",
                await ProjectClient.ProblemAsync(late),
                StringComparison.Ordinal);
        }

        Assert.Equal("R1=22k", await project.PartsAsync());
    }

    [Fact]
    public async Task Of_changes_at_the_same_moment_only_one_is_made()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        var responses = await Task.WhenAll(Enumerable.Range(1, 8).Select(k => project.TryEditAsync(1, Resistor($"R{k}"))));

        Assert.Single(responses, response => response.IsSuccessStatusCode);
        Assert.Equal(7, responses.Count(response => response.StatusCode == HttpStatusCode.Conflict));
        Assert.Equal(2, (await project.GetAsync("/versions")).GetProperty("versions").GetArrayLength());
        Assert.DoesNotContain(" ", await project.PartsAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_undo_at_the_same_moment_as_an_edit_does_not_hide_it()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, Resistor("R1"));

        var responses = await Task.WhenAll(Enumerable.Range(1, 8).Select(k =>
            k % 2 == 0 ? project.PostAsync("/undo", new { version = 2 }) : project.TryEditAsync(2, Resistor($"C{k}"))));

        Assert.Single(responses, response => response.IsSuccessStatusCode);
    }

    [Fact]
    public async Task Every_version_can_be_read_and_brought_back()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, Resistor("R1", "10k"));
        await project.EditAsync(2, Value("R1", "22k"));

        // A change after an undo does not take the place of what was undone.
        await project.ChangeAsync("/undo", 3);
        await project.EditAsync(2, Value("R1", "47k"));
        Assert.Equal("R1=22k", await project.PartsAsync("?version=3"));
        Assert.Equal("R1=47k", await project.PartsAsync());

        var restored = await project.ChangeAsync("/versions/3/restore", 4);
        Assert.Equal(5, restored.GetProperty("version").GetInt32());
        Assert.Equal("R1=22k", await project.PartsAsync());
        await project.ChangeAsync("/undo", 5);
        Assert.Equal("R1=47k", await project.PartsAsync());

        var history = (await project.GetAsync("/versions")).GetProperty("versions").EnumerateArray()
            .Select(version => $"{version.GetProperty("number")}<{version.GetProperty("parent")} {version.GetProperty("summary")}");
        Assert.Equal(
            ["5<4 Back to version 3", "4<2 Edit of version 2", "3<2 Edit of version 2", "2<1 Edit of version 1", "1< Empty design"],
            history);
    }

    [Fact]
    public async Task There_is_no_undo_before_the_first_version_and_no_redo_after_the_last()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        Assert.Equal(
            "There is nothing to undo: this is the first version.",
            await ProjectClient.ProblemAsync(await project.PostAsync("/undo", new { version = 1 })));
        Assert.Equal(
            "There is nothing to redo: no change was undone after version 1.",
            await ProjectClient.ProblemAsync(await project.PostAsync("/redo", new { version = 1 })));
    }

    [Fact]
    public async Task Draws_a_circuit_and_lays_it_out()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        // A divider: R1 from IN to the middle, R2 from there to ground.
        var drawn = await project.EditAsync(
            1,
            new { type = "add_part", reference = "R1", component = "resistor", footprint = "Axial-10.16", x = 10, y = 10, nets = new[] { new { pin = "1", net = "IN" } } },
            new { type = "add_part", reference = "R2", component = "resistor", footprint = "Axial-10.16", x = 20, y = 10, nets = new[] { new { pin = "2", net = "GND" } } },
            new { type = "add_wires", wires = new[] { new[] { new[] { 12, 10 }, new[] { 18, 10 } } } });
        Assert.Empty(drawn.GetProperty("schematicProblems").EnumerateArray());
        Assert.Equal(["R1.1", "R1.2", "R2.1", "R2.2"], Strings(drawn.GetProperty("pinsToUpdate")));

        var laidOut = await project.EditAsync(
            2,
            new { type = "update_board" },
            new { type = "set_island", net = "IN", rects = new[] { new[] { 0, 0, 10, 10 } } },
            new { type = "set_island", net = "R1.2", rects = new[] { new[] { 10, 0, 10, 10 } } },
            new { type = "set_island", net = "GND", rects = new[] { new[] { 20, 0, 10, 10 } } },
            new { type = "move_part", reference = "R1", x = 10, y = 5 },
            new { type = "move_part", reference = "R2", x = 20, y = 5 },
            new { type = "bend_lead", reference = "R2", pin = "2", x = 27, y = 8 });
        Assert.Empty(laidOut.GetProperty("boardProblems").EnumerateArray());
        Assert.Empty(laidOut.GetProperty("pinsToUpdate").EnumerateArray());

        var board = await project.GetAsync("/board");
        var lead = board.GetProperty("parts")[1].GetProperty("leads")[1];
        Assert.Equal("""{"pin":"2","name":null,"net":"GND","from":[23.15,5],"to":[27,8],"status":"connected"}""", lead.GetRawText());
        var wire = (await project.GetAsync("/schematic")).GetProperty("wires")[0];
        Assert.Equal("""{"net":"R1.2","points":[[12,10],[18,10]]}""", wire.GetRawText());
    }

    [Fact]
    public async Task A_drawing_says_what_part_and_net_everything_in_it_shows()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "10k", footprint = "Axial-10.16", x = 10, y = 10, nets = new[] { new { pin = "1", net = "IN" } } },
            new { type = "add_part", reference = "R2", component = "resistor", footprint = "Axial-10.16", x = 20, y = 10 },
            new { type = "add_wires", wires = new[] { new[] { new[] { 12, 10 }, new[] { 18, 10 } } } },
            new { type = "update_board" },
            new { type = "set_island", net = "IN", rects = new[] { new[] { 0, 0, 10, 10 } } },
            new { type = "move_part", reference = "R1", x = 10, y = 5 });

        var schematic = await ItemsAsync("schematic");
        Assert.Contains("""wire R1.2 [[[12,10],[18,10]]]""", schematic);
        Assert.Contains("mutedText R1 10k", schematic);
        Assert.Contains("netName IN IN", schematic);

        // A lead belongs to its part and is on a net.
        var board = await ItemsAsync("board");
        Assert.Contains("lead R1 IN [[[6.85,5],[5,5]]]", board.Select(item => item.Replace("[4.92,5]", "[5,5]", StringComparison.Ordinal)));
        Assert.Contains("copperText IN IN", board);
        Assert.Contains(board, item => item.StartsWith("copper IN [[[", StringComparison.Ordinal));

        // What can be hidden says with what; a wire always shows.
        Assert.Equal(["netNames", "references", "values"], await LayersAsync("schematic"));
        Assert.Equal(["components", "copper", "leads", "netNames", "references", "values"], await LayersAsync("board"));

        // An older version has its own drawing.
        Assert.Empty(await ItemsAsync("schematic", version: 1));

        async Task<JsonElement> DrawAsync(string side, int? version = null) =>
            (await project.SendAsync($"/draft/{side}", new { version, changes = Array.Empty<object>() })).GetProperty("drawing");

        async Task<IEnumerable<string>> LayersAsync(string side) =>
            (await DrawAsync(side)).GetProperty("items").EnumerateArray()
                .Select(item => item.GetProperty("layer").GetString())
                .OfType<string>()
                .Distinct()
                .Order(StringComparer.Ordinal);

        // Per item its colour, part, net and what is drawn.
        async Task<List<string>> ItemsAsync(string side, int? version = null) =>
        [
            .. (await DrawAsync(side, version)).GetProperty("items").EnumerateArray().Select(item => string.Join(
                ' ',
                new[] { "ink", "stroke", "fill", "part", "net", "text", "lines" }
                    .Select(name => item.TryGetProperty(name, out var value) ? value.ToString() : "")
                    .Where(value => value.Length > 0))),
        ];
    }

    [Theory]
    [InlineData("""{ "type": "set_valeu" }""", "set_valeu")]
    [InlineData("""{ "reference": "R1" }""", "\"type\" is missing")]
    [InlineData("""{ "type": "set_value", "ref": "R1", "value": "1k" }""", "ref")]
    [InlineData("""{ "type": "set_value", "value": "1k" }""", "reference")]
    [InlineData("""{ "type": "add_labels", "labels": [{ "name": "GND", "x": 1.5, "y": 0 }] }""", "$.edits[0].labels[0].x")]
    public async Task Input_that_makes_no_sense_is_explained(string edit, string mentioned)
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        var response = await project.TryEditAsync(1, JsonDocument.Parse(edit).RootElement);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await ProjectClient.ProblemAsync(response);
        Assert.Contains(mentioned, problem, StringComparison.Ordinal);
        Assert.DoesNotContain("Manhattan.", problem, StringComparison.Ordinal);
    }

    private static IEnumerable<string?> Strings(JsonElement list) => list.EnumerateArray().Select(item => item.GetString());
}
