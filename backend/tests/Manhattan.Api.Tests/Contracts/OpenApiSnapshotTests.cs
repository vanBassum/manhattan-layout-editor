using System.Runtime.CompilerServices;
using Manhattan.Api.Tests.Infrastructure;

namespace Manhattan.Api.Tests.Contracts;

/// <summary>
/// The OpenAPI document, which the frontend's types are generated from, may only change on purpose.
/// After a deliberate change: UPDATE_SNAPSHOTS=1 dotnet test --filter Category=Contract.
/// </summary>
[Trait("Category", "Contract")]
public sealed class OpenApiSnapshotTests(PostgresFixture postgres)
{
    static string SnapshotPath([CallerFilePath] string thisFile = "") => Path.Combine(Path.GetDirectoryName(thisFile)!, "openapi.snapshot.json");

    [Fact]
    public async Task The_openapi_document_matches_the_snapshot()
    {
        await using var factory = new ManhattanApiFactory(postgres, "Development");
        using var client = factory.CreateClient();

        var document = (await client.GetStringAsync("/api/openapi/v1.json", TestContext.Current.CancellationToken)).ReplaceLineEndings("\n");

        if (Environment.GetEnvironmentVariable("UPDATE_SNAPSHOTS") == "1")
        {
            await File.WriteAllTextAsync(SnapshotPath(), document, TestContext.Current.CancellationToken);
            return;
        }
        Assert.True(File.Exists(SnapshotPath()), "no snapshot yet: run with UPDATE_SNAPSHOTS=1");
        Assert.Equal((await File.ReadAllTextAsync(SnapshotPath(), TestContext.Current.CancellationToken)).ReplaceLineEndings("\n"), document);
    }

    [Fact]
    public async Task The_document_holds_the_command_view_and_hub_contracts()
    {
        await using var factory = new ManhattanApiFactory(postgres, "Development");
        using var client = factory.CreateClient();

        var document = await client.GetStringAsync("/api/openapi/v1.json", TestContext.Current.CancellationToken);

        foreach (var schema in new[] { "CommandBatch", "CommandResult", "ProjectView", "ViewDelta", "DragSpec", "DragPreviewMessage", "ProjectChangedMessage" })
            Assert.Contains($"\"{schema}\"", document, StringComparison.Ordinal);
    }
}
