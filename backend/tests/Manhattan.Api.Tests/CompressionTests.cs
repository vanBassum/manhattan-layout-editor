using System.Net.Http.Json;
using System.Text.Json;

namespace Manhattan.Api.Tests;

public sealed class CompressionTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("br")]
    [InlineData("gzip")]
    public async Task An_answer_is_compressed_for_who_can_read_that(string encoding)
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var project = await (await browser.PostAsJsonAsync("/api/projects", new { name = "Test" }, Token))
            .Content.ReadFromJsonAsync<JsonElement>(Token);
        browser.DefaultRequestHeaders.Add("Accept-Encoding", encoding);

        var response = await browser.PostAsJsonAsync(
            $"/api/projects/{project.GetProperty("id").GetString()}/draft/schematic", new { version = 1, changes = Array.Empty<object>() }, Token);

        response.EnsureSuccessStatusCode();
        Assert.Equal([encoding], response.Content.Headers.ContentEncoding);
    }

    [Fact]
    public async Task A_stream_of_events_is_not_held_up_by_compressing_it()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        browser.DefaultRequestHeaders.Add("Accept-Encoding", "br");

        var response = await browser.GetAsync("/api/events", HttpCompletionOption.ResponseHeadersRead, Token);

        Assert.Equal("text/event-stream", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(["identity"], response.Content.Headers.ContentEncoding);
    }
}
