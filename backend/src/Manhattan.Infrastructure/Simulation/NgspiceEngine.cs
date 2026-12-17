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

    /// <summary>As long as there can be for all traces together, so that the largest one that is allowed can be done.</summary>
    private static readonly TimeSpan TransientTimeLimit = TimeSpan.FromSeconds(60);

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

    public async Task<IReadOnlyList<TransientAnswer>> SolveTransientAsync(
        IReadOnlyList<DrivenCircuit> circuits, TransientRequest request, CancellationToken cancellationToken)
    {
        var netlist = new TransientNetlist(circuits, request);
        var solutions = new TransientSolution?[circuits.Count];
        var output = await RunInPlaceAsync(netlist.Text, TransientTimeLimit, ReadAsync, cancellationToken);
        if (circuits.Count == 1)
        {
            return [solutions[0] is { } solution ? new(solution) : new(null, WhyNotSolved(output, "course over the time", TransientTimeLimit))];
        }

        var answers = new List<TransientAnswer>();
        foreach (var (circuit, solution) in circuits.Zip(solutions))
        {
            answers.Add(solution is null ? (await SolveTransientAsync([circuit], request, cancellationToken))[0] : new(solution));
        }

        return answers;

        async Task<string> ReadAsync(Stream stream, Task<string> messages, CancellationToken token)
        {
            var plots = new BinaryPlots(stream);
            await foreach (var plot in plots.ReadAllAsync(token))
            {
                if (netlist.SolutionOf(plot) is { } solved)
                {
                    solutions[solved.Circuit] = solved.Solution;
                }
            }

            // What it has to say comes apart from the results, and in the same order.
            var text = $"{await messages}\n{plots.Rest}";
            var (simulator, troubles) = (CircuitText.SimulatorIn(text), new Queue<string?>(netlist.TroublesIn(text)));
            for (var k = 0; k < solutions.Length; k++)
            {
                if (solutions[k] is { } solution)
                {
                    var hasTrouble = !request.EndsAt(solution.Seconds is [.., var last] ? last : 0) && troubles.Count > 0;
                    solutions[k] = solution with { Simulator = simulator, Trouble = hasTrouble ? troubles.Dequeue() : null };
                }
            }

            return text;
        }
    }

    /// <param name="output">Null when it took too long.</param>
    private string WhyNotSolved(string? output, string what, TimeSpan? limit = null)
    {
        if (output is null)
        {
            return $"The simulator found no {what} within {(limit ?? TimeLimit).TotalSeconds} seconds.";
        }

        LogNotSolved(output);
        return output.Contains("can't allocate", StringComparison.Ordinal)
            ? "The simulator ran out of memory. A larger Max step or an earlier Stop helps."
            : $"The simulator found no {what} for this circuit.";
    }

    private Task<string?> RunInPlaceAsync(string netlist, CancellationToken cancellationToken) =>
        RunInPlaceAsync(netlist, TimeLimit, ReadTextAsync, cancellationToken);

    /// <summary>The messages first: the result is what comes after the last of them.</summary>
    private static async Task<string> ReadTextAsync(Stream output, Task<string> messages, CancellationToken cancellationToken)
    {
        using var reader = new StreamReader(output);
        var text = await reader.ReadToEndAsync(cancellationToken);
        return $"{await messages}\n{text}";
    }

    private async Task<string?> RunInPlaceAsync(
        string netlist, TimeSpan timeLimit, Func<Stream, Task<string>, CancellationToken, Task<string>> read, CancellationToken cancellationToken)
    {
        await _places.WaitAsync(cancellationToken);
        try
        {
            return await RunAsync(netlist, timeLimit, read, cancellationToken);
        }
        finally
        {
            _places.Release();
        }
    }

    /// <param name="read">Reads the results while they come, and the messages next to them.</param>
    /// <returns>What it said. Null when it took too long.</returns>
    private async Task<string?> RunAsync(
        string netlist, TimeSpan timeLimit, Func<Stream, Task<string>, CancellationToken, Task<string>> read, CancellationToken cancellationToken)
    {
        using var process = new Process { StartInfo = Command() };
        process.Start();
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(timeLimit);
        try
        {
            var output = read(process.StandardOutput.BaseStream, process.StandardError.ReadToEndAsync(limit.Token), limit.Token);
            await WriteAsync(process.StandardInput, netlist, limit.Token);
            await process.WaitForExitAsync(limit.Token);
            return await output;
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
