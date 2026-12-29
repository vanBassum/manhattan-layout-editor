using System.Net;
using System.Text.Json;
using Manhattan.Api.Tests.Projects;
using Manhattan.Application.Simulation;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>Sweeps of circuits of which the answer is known, with the real simulator.</summary>
public sealed class SweepRunnerTests(PostgresFixture postgres, NgspiceFixture ngspice)
{
    private static readonly Design Divider =
        Circuits.Of("R1 resistor 3k IN A", "R2 resistor 1k A GND", "RV1 trimmer 10k IN W GND").SetSource("IN", 12).SetTrimmer("RV1", 50);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static SweepAxis Over(SweepKind kind, string? subject, decimal from, decimal to, decimal step) =>
        new(new(kind, subject), from, to, step);

    private static (Sweep Sweep, string[] Readings) Of(SweepAxis x, SweepAxis? traces, params string[] readings) =>
        (new(x, traces), readings);

    private static SweepRunner RunnerOf(Design design, ICircuitSimulator simulator, TimeProvider? clock = null)
    {
        var projects = new OneDesign(design);
        return new(projects, new OperatingPoint(projects, simulator), clock ?? TimeProvider.System);
    }

    private async Task<ICircuitSimulator> NgspiceAsync() => new NgspiceEngine(
        new ConfigurationBuilder().AddInMemoryCollection((await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value)).Build(),
        NullLogger<NgspiceEngine>.Instance);

    private async Task<SweepResult> MeasureAsync(
        Design design, (Sweep Sweep, string[] Readings) sweep, ICircuitSimulator? simulator = null, TimeProvider? clock = null) =>
        await RunnerOf(design, simulator ?? await NgspiceAsync(), clock)
            .MeasureAsync(Guid.Empty, null, [], SweepData.Of(sweep.Sweep), sweep.Readings, Token);

    private static IReadOnlyList<double?> Column(SweepResult result, string name) => result.Columns.Single(column => column.Name == name).Values;

    private static void AssertFollows(SweepResult result, string reading, double tolerance, Func<double, double> formula)
    {
        Assert.Empty(result.Failed);
        Assert.All(result.X.Values.Zip(Column(result, reading)), point => Assert.Equal(formula((double)point.First), point.Second!.Value, tolerance));
    }

    [Fact]
    public async Task A_trimmer_divides_in_a_straight_line() => AssertFollows(
        await MeasureAsync(Divider, Of(Over(SweepKind.Trimmer, "RV1", 5, 95, 0.5m), null, "W")), "W", 1e-5, percent => 12 * (1 - (percent / 100)));

    [Fact]
    public async Task A_resistor_divides_by_its_value() => AssertFollows(
        await MeasureAsync(Divider, Of(Over(SweepKind.Resistance, "R2", 100, 10000, 100), null, "A")), "A", 1e-5, ohms => 12 * ohms / (3000 + ohms));

    [Fact]
    public async Task A_source_and_a_current_source_are_proportional()
    {
        AssertFollows(await MeasureAsync(Divider, Of(Over(SweepKind.Voltage, "IN", -5, 5, 0.5m), null, "A")), "A", 1e-6, volts => volts / 4);
        AssertFollows(
            await MeasureAsync(Circuits.Of("I1 current-source 1mA GND A", "R1 resistor 1k A GND"), Of(Over(SweepKind.Current, "I1", 0.001m, 0.01m, 0.001m), null, "A")),
            "A",
            1e-5,
            amps => 1000 * amps);
    }

    [Fact]
    public async Task There_is_a_column_of_logarithmic_points_for_every_listed_trace()
    {
        var design = Circuits.Of("I1 current-source 1mA GND A", "R1 resistor 1k A GND");
        var current = new SweepAxis(new(SweepKind.Current, "I1"), 0.000001m, 0.001m, 1, Points: 4, IsLogarithmic: true);
        var temperatures = new SweepAxis(new(SweepKind.Temperature), 0, 1, 1, Listed: [-40, 25]);

        var result = await MeasureAsync(design, Of(current, temperatures, "A", "I(R1)"));

        Assert.Equal([0.000001m, 0.00001m, 0.0001m, 0.001m], result.X.Values);
        Assert.Equal([-40m, 25m], result.Traces!.Values);
        Assert.All(Column(result, "A").Zip(Column(result, "I(R1)")), point => Assert.Equal(point.Second!.Value * 1000, point.First!.Value, 1e-9));
    }

    [Fact]
    public async Task Halfway_a_symmetrical_supply_there_is_no_voltage()
    {
        var design = Circuits.Of("R1 resistor 1k V+ A", "R2 resistor 1k A V-", "R3 resistor 1k A GND")
            .SetSource("V+", 0).SetSupply(new("V-", SupplyKind.Voltage, 0, "V-", "GND", Formula: "-V+.Voltage"));

        var result = await MeasureAsync(design, Of(Over(SweepKind.Voltage, "V+", 1, 15, 1), null, "A", "V-"));

        AssertFollows(result, "A", 1e-9, _ => 0);
        AssertFollows(result, "V-", 1e-9, volts => -volts);
    }

    [Fact]
    public async Task A_sweeper_takes_all_that_names_it_along_in_the_order_of_its_range()
    {
        var design = Circuits.Of("R1 resistor 1k A GND")
            .SetSupply(new("I1", SupplyKind.Current, 0, "A", "GND", Formula: "S1.Value / 10"))
            .SetSweeper(new("S1", 0.05, 0.01, Points: 5, IsLog: false, Quantity: SweepQuantity.Current));

        var result = await RunnerOf(design, await NgspiceAsync()).MeasureAsync(Guid.Empty, null, [], null, ["A", "I1.Voltage / I1.Current", "1 / (S1.Value - 30 mA)"], Token);

        Assert.Equal([0.05m, 0.04m, 0.03m, 0.02m, 0.01m], result.X.Values);
        AssertFollows(result, "A", 1e-6, amps => 100 * amps);
        AssertFollows(result, "I1.Voltage / I1.Current", 1e-3, _ => 1000);
        Assert.Equal([false, false, true, false, false], Column(result, "1 / (S1.Value - 30 mA)").Select(value => value is null));
    }

    [Fact]
    public async Task A_diode_loses_less_than_two_millivolts_for_each_degree()
    {
        var design = Circuits.Of("I1 current-source 1mA GND A", "D1 diode X GND A").WithModel("X", ".model X D(IS=1e-14 N=1)");

        var volts = Column(await MeasureAsync(design, Of(Over(SweepKind.Temperature, null, 0, 75, 25), null, "A")), "A");

        Assert.All(volts.Zip(volts.Skip(1)), step => Assert.InRange((step.Second!.Value - step.First!.Value) / 25, -2.0e-3, -1.6e-3));
    }

    [Fact]
    public async Task Every_point_of_two_parameters_is_what_is_measured_there_alone()
    {
        var simulator = await NgspiceAsync();
        var sweep = Of(Over(SweepKind.Trimmer, "RV1", 10, 90, 8), Over(SweepKind.Temperature, null, 0, 75, 15), "Ic(Q2)", "VOUT");

        var result = await MeasureAsync(Circuits.OutputStage, sweep, simulator);

        Assert.Equal(66, Column(result, "VOUT").Count);
        foreach (var (k, design) in sweep.Sweep.Over(Circuits.OutputStage).Index().Where(point => point.Index % 7 == 0))
        {
            var alone = (await new OperatingPoint(new OneDesign(design), simulator).MeasureAsync(Guid.Empty, null, [], Token)).Readings!;
            Assert.Equal(alone.Nets.Single(net => net.Net == "VOUT").Volts, Column(result, "VOUT")[k]);
            Assert.Equal(alone.Transistors.Single(transistor => transistor.Reference == "Q2").CollectorAmps, Column(result, "Ic(Q2)")[k]);
        }
    }

    [Fact]
    public async Task A_wrong_or_missing_answer_is_a_gap_and_the_rest_goes_on()
    {
        var simulator = new Tampered(await NgspiceAsync(), (k, answer) => k switch
        {
            60 => new(answer.Solution! with { Volts = answer.Solution.Volts.ToDictionary(net => net.Key, net => net.Value * 1.01) }),
            61 => new(null, "It hangs."),
            _ => answer,
        });

        var result = await MeasureAsync(Divider, Of(Over(SweepKind.Trimmer, "RV1", 10, 90, 1), null, "W"), simulator);

        Assert.Equal([60, 61], result.Failed.Select(point => point.Point));
        Assert.Contains("do not add up", result.Failed[0].Reason, StringComparison.Ordinal);
        Assert.Equal("It hangs.", result.Failed[1].Reason);
        Assert.Equal([60, 61], Column(result, "W").Index().Where(value => value.Item is null).Select(value => value.Index));
    }

    [Theory]
    [InlineData("R1 resistor 1k X.Voltage X", "X", "\"X.Voltage\"")]
    [InlineData("R1 resistor 1k I(R1) GND", "I(R1)", "\"I(R1)\"")]
    public async Task Two_readings_with_one_name_are_refused_with_what_to_do(string part, string net, string name)
    {
        var design = Circuits.Of(part, "R9 resistor 1k X GND").SetSource(net, 5);

        var refusal = await Assert.ThrowsAsync<DomainException>(
            () => MeasureAsync(design, Of(Over(SweepKind.Temperature, null, 0, 50, 10), null), new Unreachable()));

        Assert.Contains(name, refusal.Message, StringComparison.Ordinal);
    }

    private sealed class Unreachable : FakeSimulator
    {
        public override Task<IReadOnlyList<Answer>> SolveAsync(IReadOnlyList<Circuit> circuits, Tolerances tolerances, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("This should have been refused before.");
    }

    [Fact]
    public async Task A_step_can_have_more_decimals_than_people_write()
    {
        var sweep = Of(Over(SweepKind.Resistance, "R2", 1000, 1001, 0.1234567890123456m), null, "A");

        AssertFollows(await MeasureAsync(Divider, sweep), "A", 1e-5, ohms => 12 * ohms / (3000 + ohms));
    }

    [Fact]
    public async Task Knows_nothing_of_the_analysis_that_it_repeats()
    {
        var design = Circuits.Of("R1 resistor 1k A GND").SetSource("A", 1);
        var sweep = Of(Over(SweepKind.Temperature, null, 10, 30, 10), null, "Twice");

        var result = await new SweepRunner(new OneDesign(design), new TwiceTheTemperature(), TimeProvider.System)
            .MeasureAsync(Guid.Empty, null, [], SweepData.Of(sweep.Sweep), sweep.Readings, Token);

        Assert.Equal([20, 40, 60], Assert.Single(result.Columns).Values);
    }

    private sealed class TwiceTheTemperature : IPointAnalysis
    {
        public IReadOnlyList<AvailableReading> ReadingsOf(Circuit circuit) => [new(ReadingGroup.Nets, "Twice", "Twice", "°C")];

        public Task<IReadOnlyList<PointResult>> MeasureAsync(IReadOnlyList<Circuit> circuits, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<PointResult>>(
                [.. circuits.Select(circuit => new PointResult(new Dictionary<string, double?> { ["Twice"] = 2 * circuit.Temperature }, null, null))]);
    }

    [Fact]
    public async Task A_sweep_that_takes_too_long_keeps_what_it_has()
    {
        var clock = new ManualClock();
        var simulator = new Tampered(await NgspiceAsync(), (_, answer) => answer) { After = () => clock.Seconds += 61 };

        var result = await MeasureAsync(Divider, Of(Over(SweepKind.Trimmer, "RV1", 10, 34, 0.1m), null, "W"), simulator, clock);

        Assert.Equal(Enumerable.Range(200, 41), result.Failed.Select(point => point.Point));
        Assert.NotNull(Column(result, "W")[199]);
    }

    [Fact]
    public async Task A_simulator_that_hangs_does_not_take_longer_than_a_sweep_can()
    {
        var sweep = Of(Over(SweepKind.Trimmer, "RV1", 10, 90, 10), null, "W");

        var result = await MeasureAsync(Divider, sweep, new Hanging(), new HurriedClock()).WaitAsync(TimeSpan.FromSeconds(10), Token);

        Assert.Equal(9, result.Failed.Count);
        Assert.All(result.Failed, point => Assert.Contains("longer than 60 seconds", point.Reason, StringComparison.Ordinal));
    }

    private sealed class Hanging : FakeSimulator
    {
        public override async Task<IReadOnlyList<Answer>> SolveAsync(IReadOnlyList<Circuit> circuits, Tolerances tolerances, CancellationToken cancellationToken)
        {
            await Task.Delay(Timeout.Infinite, cancellationToken);
            return [];
        }
    }

    /// <summary>A minute is over in 60 ms.</summary>
    private sealed class HurriedClock : TimeProvider
    {
        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period) =>
            System.CreateTimer(callback, state, dueTime / 1000, period);
    }

    [Fact]
    public async Task Stops_when_nobody_waits_for_it()
    {
        using var leaving = new CancellationTokenSource();
        var groups = 0;
        var simulator = new Tampered(await NgspiceAsync(), (_, answer) => answer)
        {
            After = () =>
            {
                groups++;
                leaving.Cancel();
            },
        };
        var sweep = SweepData.Of(Of(Over(SweepKind.Trimmer, "RV1", 0, 100, 0.1m), null).Sweep);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => RunnerOf(Divider, simulator).MeasureAsync(Guid.Empty, null, [], sweep, null, leaving.Token));

        Assert.Equal(1, groups);
    }

    [Fact]
    public async Task The_bench_runs_with_what_is_not_saved_and_gives_every_step_when_it_is_measured()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, DividerParts);

        var events = await EventsAsync(await project.PostAsync("/measurements/operating-point/sweep", Unsaved(
            new { type = "set_sweeper", name = "S1", quantity = "voltage", start = 0, end = 12, points = 241 },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 1, positive = "IN", negative = "GND", formula = "S1.Value" },
            new { type = "set_meter", name = "M1", positive = "OUT", negative = "GND" })));

        Assert.Equal([0, 200, 241], events.Select(progress => progress.GetProperty("done").GetInt32()));
        Assert.Equal([0, 200, 41], events.Select(progress => progress.GetProperty("points").GetArrayLength()));
        var readings = events.SelectMany(progress => progress.GetProperty("points").EnumerateArray()).Select(point => point.GetProperty("readings")).ToList();
        Assert.All(readings.Index(), step =>
        {
            Assert.Equal(step.Index * 0.05, step.Item.GetProperty("S1.Value").GetDouble(), 1e-9);
            Assert.Equal(step.Index * 0.05 / 4, step.Item.GetProperty("M1.Voltage").GetDouble(), 1e-6);
        });

        // Only what an instrument reads.
        Assert.Equal(
            ["IN.Current", "IN.Power", "IN.Voltage", "M1.Voltage", "S1.Value"],
            readings[0].EnumerateObject().Select(reading => reading.Name).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task Says_why_the_bench_cannot_run()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, [.. DividerParts.Take(2)]);

        async Task<string> RefusedAsync(params object[] edits)
        {
            var refused = await project.PostAsync("/measurements/operating-point/sweep", Unsaved(edits));
            Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
            return await ProjectClient.ProblemAsync(refused);
        }

        Assert.StartsWith("There is no sweeper", await RefusedAsync(), StringComparison.Ordinal);
        Assert.StartsWith(
            "Nothing was measured. No direct current",
            await RefusedAsync(new { type = "set_sweeper", name = "S1", start = 0, end = 5, points = 3 }),
            StringComparison.Ordinal);
        Assert.Equal(
            "S1 cannot run. The start and the end are the same.",
            await RefusedAsync(new { type = "set_sweeper", name = "S1", start = 5, end = 5, points = 3 }));
    }

    private static object Unsaved(params object[] edits) =>
        new { version = (int?)null, changes = edits.Select(edit => new { edit, madeOn = 2 }) };

    private static readonly object[] DividerParts =
    [
        new { type = "add_part", reference = "R1", component = "resistor", value = "3k", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
        new { type = "add_part", reference = "C1", component = "capacitor", value = "1uF", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
        new { type = "add_part", reference = "R2", component = "resistor", value = "1k", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
        new { type = "set_supply", name = "IN", kind = "voltage", value = 12, positive = "IN", negative = "GND" },
    ];

    private static async Task<List<JsonElement>> EventsAsync(HttpResponseMessage response)
    {
        Assert.Equal("text/event-stream", response.Content.Headers.ContentType?.MediaType);
        return
        [
            .. (await response.Content.ReadAsStringAsync(Token)).Split('\n').Where(line => line.StartsWith("data: ", StringComparison.Ordinal))
                .Select(line => JsonDocument.Parse(line[6..]).RootElement),
        ];
    }

    /// <summary>A simulator of which some answers are changed, by their place in the whole sweep.</summary>
    private sealed class Tampered(ICircuitSimulator simulator, Func<int, Answer, Answer> change) : FakeSimulator
    {
        private int _count;

        public Action After { get; init; } = () => { };

        public override async Task<IReadOnlyList<Answer>> SolveAsync(IReadOnlyList<Circuit> circuits, Tolerances tolerances, CancellationToken cancellationToken)
        {
            var answers = await simulator.SolveAsync(circuits, tolerances, cancellationToken);
            After();
            return [.. answers.Select(answer => change(_count++, answer))];
        }
    }

    private sealed class ManualClock : TimeProvider
    {
        public long Seconds { get; set; }

        public override long TimestampFrequency => 1;

        public override long GetTimestamp() => Seconds;
    }
}
