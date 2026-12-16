using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;

[assembly: AssemblyFixture(typeof(Manhattan.Api.Tests.Simulation.NgspiceFixture))]

namespace Manhattan.Api.Tests.Simulation;

/// <summary>The real simulator in a container, started by the first test that needs it.</summary>
public sealed class NgspiceFixture : IAsyncDisposable
{
    private readonly Lazy<Task<IContainer>> _container = new(StartAsync);

    /// <summary>The settings to run a program in the container: the simulator, or something else in its place.</summary>
    public async Task<(string Key, string Value)[]> SettingsAsync(string program = "ngspice") =>
    [
        .. new[] { "docker", "exec", "-i", (await _container.Value).Id, program }.Index()
            .Select(word => ($"Simulation:Ngspice:{word.Index}", word.Item)),
    ];

    public async ValueTask DisposeAsync()
    {
        if (_container.IsValueCreated)
        {
            await (await _container.Value).DisposeAsync();
        }
    }

    private static async Task<IContainer> StartAsync()
    {
        var image = new ImageFromDockerfileBuilder()
            .WithDockerfileDirectory(Path.Combine(AppContext.BaseDirectory, "Ngspice"))
            .WithName("manhattan-ngspice-tests")
            .WithCleanUp(false) // the next run starts sooner
            .Build();
        await image.CreateAsync();
        var container = new ContainerBuilder(image).Build();
        await container.StartAsync();
        return container;
    }
}
