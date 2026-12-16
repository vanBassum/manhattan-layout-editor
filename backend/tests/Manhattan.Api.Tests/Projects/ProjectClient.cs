using System.Net.Http.Json;
using System.Text.Json;

namespace Manhattan.Api.Tests.Projects;

/// <summary>One project, used over HTTP.</summary>
internal sealed class ProjectClient(HttpClient http, Guid id)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public Guid Id => id;

    public static async Task<ProjectClient> CreateAsync(HttpClient http, string name = "Test")
    {
        var response = await http.PostAsJsonAsync("/api/projects", new { name }, Token);
        return new(http, (await ReadAsync(response)).GetProperty("id").GetGuid());
    }

    public Task<HttpResponseMessage> PostAsync(string path, object body) =>
        http.PostAsJsonAsync($"/api/projects/{id}{path}", body, Token);

    public async Task<JsonElement> SendAsync(string path, object body) => await ReadAsync(await PostAsync(path, body));

    public Task<HttpResponseMessage> TryEditAsync(int version, params object[] edits) =>
        PostAsync("/edits", new { version, summary = $"Edit of version {version}", edits });

    public async Task<JsonElement> EditAsync(int version, params object[] edits) =>
        await ReadAsync(await TryEditAsync(version, edits));

    public async Task<JsonElement> ChangeAsync(string path, int version) => await ReadAsync(await PostAsync(path, new { version }));

    public async Task<JsonElement> GetAsync(string path) =>
        await ReadAsync(await http.GetAsync($"/api/projects/{id}{path}", Token));

    /// <summary>The parts with their values, as "R1=10k".</summary>
    public async Task<string> PartsAsync(string query = "") => string.Join(
        ' ',
        (await GetAsync($"/schematic{query}")).GetProperty("parts").EnumerateArray()
            .Select(part => $"{part.GetProperty("reference")}={part.GetProperty("value")}"));

    public static async Task<string> ProblemAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("detail").GetString()!;

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync(Token));
        return await response.Content.ReadFromJsonAsync<JsonElement>(Token);
    }
}
