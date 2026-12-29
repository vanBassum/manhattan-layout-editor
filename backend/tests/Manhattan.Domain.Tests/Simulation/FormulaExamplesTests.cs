using System.Text.Json;
using System.Text.Json.Serialization;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

/// <summary>The examples that the viewer is tested with as well, so that it shows what is measured.</summary>
public sealed class FormulaExamplesTests
{
    private sealed record Examples(Dictionary<string, Reading> Readings, Formula[] Formulas, SweepRange[] Ranges);

    private sealed record Reading(string Unit, double Value);

    private sealed record Formula(string Text, double? Value, string? Unit, string? Problem);

    private sealed record SweepRange(double Start, double End, int Points, bool IsLog, SweepSeries? Series, double[]? Values, string? Problem);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
    };

    private static readonly Examples All = JsonSerializer.Deserialize<Examples>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "formula-examples.json")), Json)!;

    [Fact]
    public void Every_formula_has_its_value_and_unit_or_its_problem()
    {
        var units = All.Readings.ToDictionary(reading => reading.Key, reading => reading.Value.Unit);
        var sample = All.Readings.ToDictionary(reading => reading.Key, reading => reading.Value.Value);

        foreach (var (text, value, unit, problem) in All.Formulas)
        {
            if (problem is not null)
            {
                Assert.Equal(problem, Assert.Throws<DomainException>(() => InstrumentFormula.Parse(text, units, "reading")).Message);
                continue;
            }

            var formula = InstrumentFormula.Parse(text, units, "reading");
            Assert.Equal((text, unit), (text, formula.Unit));
            var found = formula.ValueIn(sample);
            Assert.True(value is null ? !double.IsFinite(found) : Math.Abs(found - value.Value) < 1e-9, $"{text} is {found}");
        }
    }

    [Fact]
    public void Every_range_has_its_values_or_its_problem()
    {
        foreach (var range in All.Ranges)
        {
            var sweeper = new Sweeper("S1", range.Start, range.End, range.Points, range.IsLog, range.Series);
            var bench = Design.Empty.SetSweeper(sweeper).Bench;

            if (range.Problem is { } problem)
            {
                Assert.Equal($"S1 cannot run. {problem}", Assert.Throws<DomainException>(() => Sweep.Of(bench)).Message);
            }
            else
            {
                Assert.Equal(range.Values!, Sweep.Of(bench)!.X.Values.Select(value => (double)value));
            }
        }
    }
}
