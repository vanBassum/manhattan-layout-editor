using System.Diagnostics;
using System.Text;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>
/// Solves circuits with ngspice. This is the only place that knows about it. Circuits that come together share a
/// process. When one of them makes that hang or crash, the others are solved without it.
/// </summary>
internal sealed partial class NgspiceEngine(IConfiguration configuration, ILogger<NgspiceEngine> logger) : ICircuitSimulator
{
    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(10);

    private readonly SemaphoreSlim _places = new(2);

    /// <summary>More than one word where it runs in a container, as in development.</summary>
    private readonly List<string> _command =
        [.. configuration.GetSection("Simulation:Ngspice").GetChildren().Select(word => word.Value).OfType<string>().DefaultIfEmpty("ngspice")];

    public async Task<IReadOnlyList<Answer>> SolveAsync(
        IReadOnlyList<Circuit> circuits, Tolerances tolerances, CancellationToken cancellationToken)
    {
        var netlist = new Netlist(circuits, tolerances);
        var output = await RunInPlaceAsync(netlist.Text, cancellationToken);
        var solutions = output is null ? new Solution?[circuits.Count] : netlist.ReadSolutions(output);
        if (circuits.Count == 1)
        {
            return [solutions[0] is { } solution ? new(solution) : new(null, WhyNotSolved(output, "operating point"))];
        }

        var answers = new List<Answer>();
        foreach (var (circuit, solution) in circuits.Zip(solutions))
        {
            answers.Add(solution is null ? (await SolveAsync([circuit], tolerances, cancellationToken))[0] : new(solution));
        }

        return answers;
    }

    public async Task<IReadOnlyList<AcAnswer>> SolveAcAsync(
        IReadOnlyList<Circuit> circuits, Excitation excitation, FrequencyRange frequencies, Tolerances tolerances, CancellationToken cancellationToken)
    {
        var netlist = new AcNetlist(circuits, excitation, frequencies, tolerances);
        var output = await RunInPlaceAsync(netlist.Text, cancellationToken);
        var solutions = output is null ? new AcSolution?[circuits.Count] : netlist.ReadSolutions(output);
        if (circuits.Count == 1)
        {
            return [solutions[0] is { } solution ? new(solution) : new(null, WhyNotSolved(output, "answer to small signals"))];
        }

        var answers = new List<AcAnswer>();
        foreach (var (circuit, solution) in circuits.Zip(solutions))
        {
            answers.Add(solution is null
                ? (await SolveAcAsync([circuit], excitation, frequencies, tolerances, cancellationToken))[0]
                : new(solution));
        }

        return answers;
    }

    /// <param name="output">Null when it took too long.</param>
    private string WhyNotSolved(string? output, string what)
    {
        if (output is null)
        {
            return $"The simulator found no {what} within {TimeLimit.TotalSeconds} seconds.";
        }

        LogNotSolved(output);
        return $"The simulator found no {what} for this circuit.";
    }

    private async Task<string?> RunInPlaceAsync(string netlist, CancellationToken cancellationToken)
    {
        await _places.WaitAsync(cancellationToken);
        try
        {
            return await RunAsync(netlist, cancellationToken);
        }
        finally
        {
            _places.Release();
        }
    }

    /// <returns>Null when it took too long.</returns>
    private async Task<string?> RunAsync(string netlist, CancellationToken cancellationToken)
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
            return null;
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

        // It has no use for the settings of the application, and the secrets are among them.
        foreach (var setting in start.Environment.Keys.Where(name => name.Contains("__", StringComparison.Ordinal)).ToList())
        {
            start.Environment.Remove(setting);
        }

        return start;
    }

    [LoggerMessage(LogLevel.Information, "ngspice gave no solution:\n{Output}")]
    private partial void LogNotSolved(string output);
}
