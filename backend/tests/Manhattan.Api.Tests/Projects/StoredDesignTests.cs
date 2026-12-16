using System.Text.Json.Nodes;
using Manhattan.Infrastructure.Projects;

namespace Manhattan.Api.Tests.Projects;

public sealed class StoredDesignTests
{
    /// <summary>
    /// The file is what is in the database of existing projects. When this fails the format changed: keep reading this one,
    /// and add a file for the new one.
    /// </summary>
    [Fact]
    public async Task A_stored_design_is_read_and_written_without_a_difference()
    {
        var stored = await File.ReadAllTextAsync(
            Path.Combine(AppContext.BaseDirectory, "Projects", "stored-design-1.json"), TestContext.Current.CancellationToken);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(stored), JsonNode.Parse(written)), written);
    }
}
