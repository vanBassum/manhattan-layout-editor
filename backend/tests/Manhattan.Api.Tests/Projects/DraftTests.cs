using System.Text.Json;

namespace Manhattan.Api.Tests.Projects;

public sealed class DraftTests(PostgresFixture postgres)
{
    private static readonly object[] Drawn =
    [
        new { type = "add_part", reference = "R1", component = "resistor", value = "10k", footprint = "1206", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "GND" } } },
        new { type = "add_part", reference = "RV1", component = "trimmer", value = "10k" },
        new { type = "set_supply", name = "IN", kind = "voltage", value = 12, positive = "IN", negative = "GND" },
    ];

    private static object Value(string reference, string value) => new { type = "set_value", reference, value };

    private static object Source(double? volts) => volts is null
        ? new { type = "remove_supply", name = "IN" }
        : new { type = "set_supply", name = "IN", kind = "voltage", value = volts, positive = "IN", negative = "GND" };

    private static object Trimmer(double? percent) => new { type = "set_trimmer", reference = "RV1", percent };

    private static object Model(string parameters, string origin = "Test") =>
        new { type = "set_model", value = "BC546", text = $".model Q NPN({parameters})", origin };

    /// <summary>A project at version 2.</summary>
    private async Task<(ApiFactory Api, ProjectClient Project)> StartAsync()
    {
        var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, Drawn);
        return (api, project);
    }

    private static Task<JsonElement> SendAsync(ProjectClient project, string path, params (object Edit, int MadeOn)[] changes) =>
        project.SendAsync(
            $"/draft{path}", new { version = (int?)null, changes = changes.Select(change => new { edit = change.Edit, madeOn = change.MadeOn }) });

    /// <summary>How the changes stand, as "conflict 22k".</summary>
    private static async Task<string[]> ReviewAsync(ProjectClient project, params (object Edit, int MadeOn)[] changes) =>
    [
        .. (await SendAsync(project, "", changes)).EnumerateArray().Select(change =>
            $"{change.GetProperty("state")} {change.GetProperty("saved")}{change.GetProperty("problem")}".Trim()),
    ];

    [Fact]
    public async Task What_is_not_saved_is_drawn_on_both_sides_and_makes_no_version()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;

        foreach (var side in new[] { "schematic", "board" })
        {
            var drawn = await SendAsync(project, $"/{side}", (Value("R1", "22k"), 2));
            Assert.Contains("22k", drawn.GetProperty(side).GetProperty("parts").GetRawText(), StringComparison.Ordinal);
            Assert.Contains("22k", drawn.GetProperty("drawing").GetRawText(), StringComparison.Ordinal);
        }

        Assert.Equal("R1=10k RV1=10k", await project.PartsAsync());
        Assert.Equal(2, (await project.GetAsync("/versions")).GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task A_change_goes_along_with_what_somebody_else_did_to_other_settings()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;
        await project.EditAsync(2, Value("RV1", "5k"));

        Assert.Equal(["unsaved"], await ReviewAsync(project, (Value("R1", "22k"), 2)));
        var parts = (await SendAsync(project, "/schematic", (Value("R1", "22k"), 2))).GetProperty("schematic").GetProperty("parts");
        Assert.Equal(["22k", "5k"], parts.EnumerateArray().Select(part => part.GetProperty("value").GetString()));
    }

    [Fact]
    public async Task A_change_to_what_somebody_else_changed_waits_for_a_choice()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;
        await project.EditAsync(2, Value("R1", "47k"), Source(null), Trimmer(30), Model("IS=1e-14"));

        Assert.Equal(
            ["conflict 47k", "conflict not on the bench", "conflict 30 %", "conflict Q, Test"],
            await ReviewAsync(project, (Value("R1", "22k"), 2), (Source(5), 2), (Trimmer(60), 2), (Model("IS=2e-14"), 2)));

        // Until then what is saved counts, so nothing of it stays unseen.
        var drawn = await SendAsync(project, "/schematic", (Value("R1", "22k"), 2));
        Assert.Contains("47k", drawn.GetProperty("schematic").GetProperty("parts").GetRawText(), StringComparison.Ordinal);

        // Made again on the new version it is a choice. So is taking that version back.
        Assert.Equal(["unsaved"], await ReviewAsync(project, (Value("R1", "22k"), 3)));
        await project.ChangeAsync("/undo", 3);
        Assert.Equal(["unsaved"], await ReviewAsync(project, (Value("R1", "22k"), 2)));
    }

    [Fact]
    public async Task A_change_to_what_already_is_saved_is_none()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;
        await project.EditAsync(2, Value("R1", "22k"), Source(null), Model("IS=1e-14"));

        Assert.Equal(
            ["same", "same", "same", "same", "unsaved"],
            await ReviewAsync(
                project, (Value("R1", "22k"), 2), (Source(null), 2), (Trimmer(null), 2), (Model("IS=10f"), 3), (Model("IS=10f BF=100"), 3)));
    }

    [Fact]
    public async Task A_change_that_is_not_possible_says_why_and_does_not_stop_the_others()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;
        var tooFar = (await ReviewAsync(project, (Trimmer(200), 2))).Single();
        await project.EditAsync(2, new { type = "remove_parts", references = new[] { "RV1" } });

        Assert.Equal(
            [
                "impossible The position of RV1 is from 0 to 100%, not 200%.",
                "impossible There is no part \"RV1\". There are R1.",
                "unsaved",
            ],
            [
                tooFar,
                .. await ReviewAsync(project, (Trimmer(60), 2), (Value("R1", "22k"), 2)),
            ]);
        var drawn = await SendAsync(project, "/schematic", (Trimmer(60), 2), (Value("R1", "22k"), 2));
        Assert.Contains("22k", drawn.GetProperty("schematic").GetProperty("parts").GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_sweeper_that_was_saved_can_make_way_for_one_with_another_name()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;
        object Sweeper(string name) => new { type = "set_sweeper", name, start = 0, end = 5, points = 11 };
        await project.EditAsync(2, Sweeper("S1"));
        var removed = new { type = "remove_sweeper", name = "S1" };

        Assert.Equal(["unsaved", "unsaved"], await ReviewAsync(project, (removed, 3), (Sweeper("IC"), 3)));
        await project.EditAsync(3, removed, Sweeper("IC"));
        Assert.StartsWith("impossible", Assert.Single(await ReviewAsync(project, (Sweeper("S2"), 4))), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Only_changes_to_the_circuit_can_wait()
    {
        var (api, project) = await StartAsync();
        await using var _ = api;

        var response = await project.PostAsync("/draft", new { version = 2, changes = new[] { new { edit = Drawn[0], madeOn = 2 } } });

        Assert.Equal(
            "At $.changes[0].edit: There is no type \"add_part\" here. "
            + "The types of edits are set_value, set_supply, remove_supply, set_meter, remove_meter, set_plotter, remove_plotter, set_sweeper, remove_sweeper, rename_instrument, set_trimmer, set_environment, set_model, set_ac, set_ac_channels, set_transient, set_transient_channels, set_spectrum, set_limits, use_limits.",
            await ProjectClient.ProblemAsync(response));
    }
}
