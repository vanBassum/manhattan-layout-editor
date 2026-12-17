using System.Globalization;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using Manhattan.Application.Drafts;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Measures the operating point again and again, while one or two parameters change.</summary>
public sealed class ParameterSweep(IProjectRepository projects, ICircuitSimulator simulator, TimeProvider clock)
{
    /// <summary>How many are solved in one go. More is not faster, and says less often how far it is.</summary>
    private const int GroupSize = 200;

    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(60);

    /// <param name="version">Left out: the current one.</param>
    /// <param name="changes">What is not saved yet, the sweep itself too.</param>
    public async Task<SweepSetup> GetSetupAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        var design = draft.Design;
        var options = SweepOption.Of(design);
        var (sweep, readings) = SweepOf(design, options);
        var (problem, start) = ((string?)null, design);
        try
        {
            sweep.Check(design);
            start = sweep.Over(design).First();
        }
        catch (DomainException refusal)
        {
            problem = refusal.Message;
        }

        var circuit = new Circuit(start);
        return new(
            BenchView.Of(draft.Version.Number, design),
            SweepData.Of(sweep),
            problem,
            circuit.Gaps,
            InputsOf(circuit, sweep),
            problem is null ? SweepAxisValues.Of(sweep.X) : null,
            problem is null && sweep.Traces is { } traces ? SweepAxisValues.Of(traces) : null,
            options,
            readings);
    }

    /// <inheritdoc cref="GetSetupAsync"/>
    /// <returns>The sweep, ready to be measured. Refused when that is not possible.</returns>
    public async Task<PreparedSweep> PrepareAsync(
        Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        var draft = await Draft.LoadAsync(projects, id, version, changes, cancellationToken);
        return Prepare(draft.Version.Number, draft.Design);
    }

    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    /// <param name="readings">The columns to give. Left out: the channels of the sweep.</param>
    public async Task<SweepResult> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, IReadOnlyList<string>? readings, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        var prepared = Prepare(loaded.Number, temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design);
        var names = readings ?? [.. prepared.Sweep.Channels.Select(channel => channel.Reading)];
        var known = SweepReading.Of(prepared.First).Select(reading => reading.Name).ToHashSet();
        if (names.FirstOrDefault(name => !known.Contains(name)) is { } unknown)
        {
            throw new DomainException($"There is no reading \"{unknown}\". There are {string.Join(", ", known)}.");
        }

        var result = (await MeasureAsync(prepared, cancellationToken).LastAsync(cancellationToken)).Result!;
        return result with { Columns = [.. result.Columns.Where(column => names.Contains(column.Name))] };
    }

    /// <returns>How far it is after every group, and the result with the last one.</returns>
    public async IAsyncEnumerable<SweepProgress> MeasureAsync(
        PreparedSweep prepared, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var start = clock.GetTimestamp();
        var total = prepared.Sweep.Count;
        var table = new SweepTable(prepared, total);
        foreach (var group in prepared.Sweep.Over(prepared.Design).Chunk(GroupSize))
        {
            if (clock.GetElapsedTime(start) > TimeLimit)
            {
                table.Skip(group.Length, $"Not measured: the sweep took longer than {TimeLimit.TotalSeconds} seconds.");
                continue;
            }

            yield return new(table.Count, total, null);
            List<Circuit> circuits = [.. group.Select(design => new Circuit(design))];
            var answers = await simulator.SolveAsync(circuits, Tolerances.AtRest, cancellationToken);
            foreach (var (circuit, answer) in circuits.Zip(answers))
            {
                table.Add(Measurement.Of(circuit, answer));
            }
        }

        yield return new(total, total, table.ToResult());
    }

    private static PreparedSweep Prepare(int version, Design design)
    {
        var (sweep, _) = SweepOf(design, SweepOption.Of(design));
        sweep.Check(design);

        // The values of a sweep do not change what is missing: where they could, they are refused before.
        var first = new Circuit(sweep.Over(design).First());
        return first.Gaps.Count == 0
            ? new(version, design, sweep, first, InputsOf(first, sweep))
            : throw new DomainException($"Nothing was measured. {string.Join(' ', first.Gaps.Select(gap => gap.Message))}");
    }

    private static (Sweep Sweep, IReadOnlyList<SweepReading> Readings) SweepOf(Design design, IReadOnlyList<SweepOption> options)
    {
        var readings = SweepReading.Of(new Circuit(design));
        return (design.Bench.Sweep ?? SweepOption.Suggest(design, options, readings), readings);
    }

    /// <summary>
    /// A code for everything that the result depends on: the circuit at the first point, and how the parameters change from
    /// there. What the design has for such a parameter itself is not in it, and neither are the channels.
    /// </summary>
    private static string InputsOf(Circuit circuit, Sweep sweep)
    {
        var models = circuit.Elements
            .Select(element => element switch { Diode diode => diode.Model, Transistor transistor => transistor.Model, _ => null })
            .OfType<SpiceModel>().Select(model =>
                $"{model.Kind} {string.Join(' ', model.Parameters.Select(parameter => string.Create(CultureInfo.InvariantCulture, $"{parameter.Key}={parameter.Value:R}")))}");
        string[] inputs =
        [
            sweep.X.ToString(),
            $"{sweep.Traces}",
            string.Create(CultureInfo.InvariantCulture, $"{circuit.Temperature:R}"),
            .. circuit.Sources.Select(source => source.ToString()),
            .. circuit.Elements.Select(element => element.ToString()),
            .. models,
        ];
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('\n', inputs))))[..16];
    }
}

/// <summary>A sweep that can be measured: nothing is missing.</summary>
public sealed record PreparedSweep
{
    internal int Version { get; }

    internal Design Design { get; }

    internal Sweep Sweep { get; }

    /// <summary>The circuit at the first point.</summary>
    internal Circuit First { get; }

    internal string Inputs { get; }

    internal PreparedSweep(int version, Design design, Sweep sweep, Circuit first, string inputs) =>
        (Version, Design, Sweep, First, Inputs) = (version, design, sweep, first, inputs);
}
