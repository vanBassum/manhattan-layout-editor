using System.Diagnostics;
using System.Text;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>
/// Solves circuits with ngspice. This is the only place that knows about it. Each circuit gets a process of its own, so
/// one that hangs or crashes takes nothing along.
/// </summary>
internal sealed partial class NgspiceEngine(IConfiguration configuration, ILogger<NgspiceEngine> logger) : ICircuitSimulator
{
    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(10);

    private readonly SemaphoreSlim _places = new(2);

    /// <summary>More than one word where it runs in a container, as in development.</summary>
    private readonly List<string> _command =
        [.. configuration.GetSection("Simulation:Ngspice").GetChildren().Select(word => word.Value).OfType<string>().DefaultIfEmpty("ngspice")];

    public async Task<Solution> SolveAsync(Circuit circuit, Tolerances tolerances, CancellationToken cancellationToken)
    {
        var netlist = new Netlist(circuit, tolerances);
        await _places.WaitAsync(cancellationToken);
        try
        {
            var output = await RunAsync(netlist.Text, cancellationToken);
            return netlist.ReadSolution(output) ?? throw NotSolved(output);
        }
        finally
        {
            _places.Release();
        }
    }

    private NoSolutionException NotSolved(string output)
    {
        LogNotSolved(output);
        return new("The simulator found no operating point for this circuit.");
    }

    private async Task<string> RunAsync(string netlist, CancellationToken cancellationToken)
    {
        using var process = new Process { StartInfo = Command() };
        process.Start();
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(TimeLimit);
        try
        {
            var output = process.StandardOutput.ReadToEndAsync(limit.Token);
            var messages = process.StandardError.ReadToEndAsync(limit.Token);
            await WriteAsync(process.StandardInput, netlist, limit.Token);
            await process.WaitForExitAsync(limit.Token);

            // The messages first: the result is what comes after the last of them.
            return $"{await messages}\n{await output}";
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new NoSolutionException($"The simulator found no operating point within {TimeLimit.TotalSeconds} seconds.");
        }
        finally
        {
            if (!process.HasExited)
            {
                process.Kill(entireProcessTree: true);
            }
        }
    }

    private static async Task WriteAsync(StreamWriter input, string netlist, CancellationToken cancellationToken)
    {
        try
        {
            await input.WriteAsync(netlist.AsMemory(), cancellationToken);
            input.Close();
        }
        catch (IOException)
        {
            // It stopped before it had read everything. What it did write says why.
        }
    }

    /// <summary>It gets the circuit and gives the answer through pipes, so there are no files to clean up.</summary>
    private ProcessStartInfo Command()
    {
        var start = new ProcessStartInfo(_command[0])
        {
            WorkingDirectory = Path.GetTempPath(),
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false),
        };

        // Without a start-up file of its own, and from the input to the end without questions.
        foreach (var argument in _command.Skip(1).Concat(["-n", "-b"]))
        {
            start.ArgumentList.Add(argument);
        }

        return start;
    }

    [LoggerMessage(LogLevel.Information, "ngspice gave no solution:\n{Output}")]
    private partial void LogNotSolved(string output);
}
