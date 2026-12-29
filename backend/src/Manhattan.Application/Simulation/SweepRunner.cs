using System.Runtime.CompilerServices;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Does an analysis again and again, while one or two parameters change. What that analysis is, is not known here.</summary>
public sealed class SweepRunner(IProjectRepository projects, IPointAnalysis analysis, TimeProvider clock)
{
    /// <summary>How many are solved in one go. More is not faster, and says less often how far it is.</summary>
    private const int GroupSize = 200;

    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(60);

    /// <summary>Refused when it cannot be measured.</summary>
    /// <inheritdoc cref="PreparedSweep.Of"/>
    internal PreparedSweep Prepare(int version, Design design, SweepData? sweep)
    {
        var prepared = PreparedSweep.Of(version, design, sweep);
        return AvailableReading.NameProblemIn(analysis.ReadingsOf(prepared.First)) is { } problem ? throw new DomainException(problem) : prepared;
    }

    /// <param name="version">Left out: the current one.</param>
    /// <param name="temporary">What is different for this measurement only. It makes no version.</param>
    /// <param name="sweep">Null: along the sweeper on the bench.</param>
    /// <param name="readings">The columns to give: readings, or formulas with them. Null: what the plotters on the bench show.</param>
    public async Task<SweepResult> MeasureAsync(
        Guid id, int? version, IReadOnlyList<CircuitEdit> temporary, SweepData? sweep, IReadOnlyList<string>? readings, CancellationToken cancellationToken)
    {
        var (_, loaded) = await projects.LoadAsync(id, version, cancellationToken);
        var prepared = Prepare(loaded.Number, temporary.Count > 0 ? DesignEdit.ApplyAll(loaded.Design, temporary) : loaded.Design, sweep);
        var available = analysis.ReadingsOf(prepared.First);
        var units = available.ToDictionary(reading => reading.Name, reading => reading.Unit);
        var columns = (readings ?? SuggestionFor(prepared.Design, available)).Distinct().Select(text => (Text: text, Formula: Read(text, units))).ToList();
        var result = (await MeasureAsync(prepared, cancellationToken).LastAsync(cancellationToken)).Result!;
        var measured = result.Columns.ToDictionary(column => column.Name, column => column.Values);
        return result with
        {
            Columns = [.. columns.Select(column => new SweepColumn(column.Text, column.Formula.Unit, ValuesOf(column.Formula, measured, prepared.Sweep.Count)))],
            Limits = result.Limits.WithoutPoints(),
        };
    }

    private static IReadOnlyList<string> SuggestionFor(Design design, IReadOnlyList<AvailableReading> available)
    {
        string[] plotted = [.. design.Bench.Plotters.Values.SelectMany(plotter => new[] { plotter.X, plotter.Y, plotter.Series }).Where(formula => formula.Length > 0)];
        return plotted.Length > 0 ? plotted : [.. AvailableReading.Suggest(design, available).Select(channel => channel.Reading)];
    }

    private static InstrumentFormula Read(string text, Dictionary<string, string> units)
    {
        try
        {
            return InstrumentFormula.Parse(text, units, "reading");
        }
        catch (DomainException problem)
        {
            throw new DomainException($"\"{text}\" cannot be given. {problem.Message} There are {string.Join(", ", units.Keys)}.");
        }
    }

    /// <summary>The value of a formula at every point. Null where a reading in it has none.</summary>
    private static double?[] ValuesOf(InstrumentFormula formula, Dictionary<string, IReadOnlyList<double?>> measured, int points)
    {
        var values = new double?[points];
        for (var k = 0; k < points; k++)
        {
            var sample = formula.Uses.Where(name => measured[name][k] is not null).ToDictionary(name => name, name => measured[name][k]!.Value);
            values[k] = formula.ValueIn(sample) is var value && double.IsFinite(value) ? value : null;
        }

        return values;
    }

    /// <returns>How far it is after every group, and the result with the last one.</returns>
    internal async IAsyncEnumerable<SweepProgress> MeasureAsync(
        PreparedSweep prepared, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var budget = new TimeBudget(clock, TimeLimit);
        var total = prepared.Sweep.Count;
        var table = new SweepTable(prepared, analysis.ReadingsOf(prepared.First), total);
        foreach (var group in prepared.Sweep.Over(prepared.Design).Chunk(GroupSize))
        {
            Circuit[] circuits = [.. group.Select(design => new Circuit(design))];
            if (await budget.DoWithinAsync(left => analysis.MeasureAsync(circuits, left), cancellationToken) is not { } points)
            {
                table.Skip(total - table.Count, $"Not measured: the sweep took longer than {TimeLimit.TotalSeconds} seconds.");
                break;
            }

            foreach (var (circuit, point) in circuits.Zip(points))
            {
                table.Add(circuit, point);
            }

            yield return new(table.Count, total, points, null);
        }

        yield return new(total, total, [], table.ToResult());
    }
}
