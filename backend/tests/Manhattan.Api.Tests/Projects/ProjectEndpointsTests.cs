using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Manhattan.Api.Tests.Projects;

public sealed class ProjectEndpointsTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Lists_the_created_projects_newest_first()
    {
        await using var api = new ApiFactory(postgres);
        var client = await api.SignInAsync();

        await client.PostAsJsonAsync("/api/projects", new { name = " First " }, Token);
        await client.PostAsJsonAsync("/api/projects", new { name = "Second" }, Token);

        var projects = await client.GetFromJsonAsync<JsonElement>("/api/projects", Token);
        Assert.Equal(["Second", "First"], projects.EnumerateArray().Select(p => p.GetProperty("name").GetString()));
    }

    [Fact]
    public async Task Answers_a_broken_rule_with_its_message()
    {
        await using var api = new ApiFactory(postgres);

        var response = await (await api.SignInAsync()).PostAsJsonAsync("/api/projects", new { name = " " }, Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(Token);
        Assert.Equal("A project needs a name.", problem.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task A_copy_starts_its_own_history()
    {
        await using var api = new ApiFactory(postgres);
        var client = await api.SignInAsync();
        var original = await ProjectClient.CreateAsync(client, "Amp");
        await original.EditAsync(1, new { type = "add_part", reference = "R1", component = "resistor", value = "10k" });

        var copied = await original.PostAsync("/duplicate", new { name = "Amp 2" });
        var copy = new ProjectClient(client, (await copied.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("id").GetGuid());
        await copy.EditAsync(1, new { type = "set_value", reference = "R1", value = "22k" });

        Assert.Equal("R1=22k", await copy.PartsAsync());
        Assert.Equal("R1=10k", await original.PartsAsync());
    }

    [Fact]
    public async Task A_deleted_project_is_in_the_bin_until_it_is_taken_out()
    {
        await using var api = new ApiFactory(postgres);
        var client = await api.SignInAsync();
        var project = await ProjectClient.CreateAsync(client, "Amp");

        await client.DeleteAsync($"/api/projects/{project.Id}", Token);

        Assert.Empty((await client.GetFromJsonAsync<JsonElement>("/api/projects", Token)).EnumerateArray());
        Assert.Single((await client.GetFromJsonAsync<JsonElement>("/api/projects?deleted=true", Token)).EnumerateArray());
        var late = await project.TryEditAsync(1, new { type = "update_board" });
        Assert.Equal(HttpStatusCode.NotFound, late.StatusCode);
        Assert.Contains("is in the bin", await ProjectClient.ProblemAsync(late), StringComparison.Ordinal);

        await project.PostAsync("/undelete", new { });
        Assert.Equal("", await project.PartsAsync());
    }
}
