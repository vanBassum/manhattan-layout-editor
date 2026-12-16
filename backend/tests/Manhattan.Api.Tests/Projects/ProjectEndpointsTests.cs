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
        var client = api.CreateClient();

        await client.PostAsJsonAsync("/api/projects", new { name = " First " }, Token);
        await client.PostAsJsonAsync("/api/projects", new { name = "Second" }, Token);

        var projects = await client.GetFromJsonAsync<JsonElement>("/api/projects", Token);
        Assert.Equal(["Second", "First"], projects.EnumerateArray().Select(p => p.GetProperty("name").GetString()));
    }

    [Fact]
    public async Task Answers_a_broken_rule_with_its_message()
    {
        await using var api = new ApiFactory(postgres);

        var response = await api.CreateClient().PostAsJsonAsync("/api/projects", new { name = " " }, Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(Token);
        Assert.Equal("A project needs a name.", problem.GetProperty("detail").GetString());
    }
}
