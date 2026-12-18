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

    private static SweepAxis Over(SweepKind kind, string? subject, decimal from, decimal to, decimal step, string? opposite = null) =>
        new(new(kind, subject, opposite), from, to, step);

    private static (Sweep Sweep, Channel[] Channels) Of(SweepAxis x, SweepAxis? traces, params string[] readings) =>
        (new(x, traces), [.. readings.Select(reading => new Channel(reading))]);

    private static SweepRunner RunnerOf(Design design, ICircuitSimulator simulator, TimeProvider? clock = null)
    {
        var projects = new OneDesign(design);
        return new(projects, new OperatingPoint(projects, simulator), clock ?? TimeProvider.System);
    }

    private async Task<ICircuitSimulator> NgspiceAsync() => new NgspiceEngine(
        new ConfigurationBuilder().AddInMemoryCollection((await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value)).Build(),
        NullLogger<NgspiceEngine>.Instance);

    private async Task<SweepResult> MeasureAsync(
        Design design, (Sweep Sweep, Channel[] Channels) sweep, ICircuitSimulator? simulator = null, TimeProvider? clock = null) =>
        await RunnerOf(design.SetSweep(sweep.Sweep).SetChannels(sweep.Channels), simulator ?? await NgspiceAsync(), clock)
            .MeasureAsync(Guid.Empty, null, [], null, Token);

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
    public async Task A_reading_along_x_is_always_a_column_of_logarithmic_points_for_every_listed_trace()
    {
        var design = Circuits.Of("I1 current-source 1mA GND A", "R1 resistor 1k A GND").SetXAxis(new("A"));
        var current = new SweepAxis(new(SweepKind.Current, "I1"), 0.000001m, 0.001m, 1, Points: 4, IsLogarithmic: true);
        var temperatures = new SweepAxis(new(SweepKind.Temperature), 0, 1, 1, Listed: [-40, 25]);

        var result = await MeasureAsync(design, Of(current, temperatures, "I(R1)"));

        Assert.Equal("A", result.XAxis!.Reading);
        Assert.Equal(["A", "I(R1)"], result.Columns.Select(column => column.Name).Order());
        Assert.Equal([0.000001m, 0.00001m, 0.0001m, 0.001m], result.X.Values);
        Assert.Equal([-40m, 25m], result.Traces!.Values);
        Assert.All(Column(result, "A").Zip(Column(result, "I(R1)")), point => Assert.Equal(point.Second!.Value * 1000, point.First!.Value, 1e-9));
    }

    [Fact]
    public async Task Halfway_a_symmetrical_supply_there_is_no_voltage()
    {
        var design = Circuits.Of("R1 resistor 1k V+ A", "R2 resistor 1k A V-", "R3 resistor 1k A GND");

        var result = await MeasureAsync(design, Of(Over(SweepKind.Supply, "V+", 1, 15, 1, "V-"), null, "A", "V-"));

        AssertFollows(result, "A", 1e-9, _ => 0);
        AssertFollows(result, "V-", 1e-9, volts => -volts);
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
    [InlineData("V1 resistor 1k V1 GND", "V1", "\"I(V1)\"")]
    [InlineData("R1 resistor 1k I(R1) GND", "I(R1)", "\"I(R1)\"")]
    public async Task Two_readings_with_one_name_are_refused_with_what_to_do(string part, string net, string name)
    {
        var design = Circuits.Of(part).SetSource(net, 5).SetSweep(Of(Over(SweepKind.Temperature, null, 0, 50, 10), null).Sweep);
        var sweep = RunnerOf(design, new Unreachable());

        var refusal = await Assert.ThrowsAsync<DomainException>(() => sweep.PrepareAsync(Guid.Empty, null, [], Token));

        Assert.Contains(name, refusal.Message, StringComparison.Ordinal);
        Assert.Equal(refusal.Message, (await sweep.GetSetupAsync(Guid.Empty, null, [], Token)).Problem);
        await Assert.ThrowsAsync<DomainException>(() => sweep.MeasureAsync(Guid.Empty, null, [], null, Token));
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
        var design = Circuits.Of("R1 resistor 1k A GND").SetSource("A", 1)
            .SetSweep(Of(Over(SweepKind.Temperature, null, 10, 30, 10), null).Sweep).SetChannels([new("Twice")]);

        var result = await new SweepRunner(new OneDesign(design), new TwiceTheTemperature(), TimeProvider.System)
            .MeasureAsync(Guid.Empty, null, [], null, Token);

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
        var sweep = RunnerOf(Divider.SetSweep(Of(Over(SweepKind.Trimmer, "RV1", 0, 100, 0.1m), null).Sweep), simulator);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => sweep.MeasureAsync(Guid.Empty, null, [], null, leaving.Token));

        Assert.Equal(1, groups);
    }

    [Fact]
    public async Task Is_set_and_measured_before_it_is_saved_and_says_how_far_it_is()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var http = await api.SignInAsync();
        var project = await ProjectClient.CreateAsync(http);
        await project.EditAsync(1, DividerParts);
        var sweep = new
        {
            type = "set_sweep",
            sweep = new { x = new { kind = "resistance", subject = "R2", from = 100, to = 1000, step = 4 } },
        };
        var request = new { version = (int?)null, changes = new[] { new { edit = sweep, madeOn = 2 } } };

        var setup = await project.SendAsync("/measurements/operating-point/sweep/setup", request);
        Assert.Equal(226, setup.GetProperty("x").GetProperty("values").GetArrayLength());
        Assert.Contains(setup.GetProperty("options").EnumerateArray(), option => option.GetProperty("name").GetString() == "R2");
        Assert.Contains(setup.GetProperty("readings").EnumerateArray(), reading => reading.GetProperty("name").GetString() == "I(R1)");

        var events = await EventsAsync(await project.PostAsync("/measurements/operating-point/sweep", request));
        Assert.Equal([0, 200, 226], events.Select(progress => progress.GetProperty("done").GetInt32()));
        var result = events[^1].GetProperty("result");
        Assert.Equal(setup.GetProperty("inputs").GetString(), result.GetProperty("inputs").GetString());
        Assert.Equal(JsonValueKind.Null, events[0].GetProperty("result").ValueKind);

        await project.EditAsync(2, sweep);
        Assert.Equal(setup.GetProperty("inputs").GetString(), (await SetupAsync(project)).GetProperty("inputs").GetString());
        await project.EditAsync(3, new { type = "set_value", reference = "R2", value = "470" });
        Assert.Equal(setup.GetProperty("inputs").GetString(), (await SetupAsync(project)).GetProperty("inputs").GetString());
        await project.EditAsync(4, new { type = "set_value", reference = "R1", value = "4k" });
        Assert.NotEqual(setup.GetProperty("inputs").GetString(), (await SetupAsync(project)).GetProperty("inputs").GetString());
    }

    [Fact]
    public async Task One_point_is_measured_again_with_everything_as_it_was_in_the_sweep_and_not_with_what_is_on_the_bench()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, DividerParts);
        object Change(object edit) => new { edit, madeOn = 2 };
        var sweep = Change(new
        {
            type = "set_sweep",
            sweep = new
            {
                x = new { kind = "resistance", subject = "R2", from = 100, to = 1000, step = 100 },
                traces = new { kind = "voltage", subject = "IN", from = 5, to = 10, step = 5 },
            },
        });
        // Not saved, and in the sweep all the same.
        var unsaved = Change(new { type = "set_value", reference = "R1", value = "1k" });
        var all = new { version = (int?)null, changes = new[] { sweep, unsaved } };
        var result = (await EventsAsync(await project.PostAsync("/measurements/operating-point/sweep", all)))[^1].GetProperty("result");
        double At(string reading, int point) => result.GetProperty("columns").EnumerateArray()
            .Single(column => column.GetProperty("name").GetString() == reading).GetProperty("values")[point].GetDouble();
        object Point(double x, double? trace, string? inputs = null) =>
            new { all.version, all.changes, at = new { x, trace, inputs = inputs ?? result.GetProperty("inputs").GetString() } };

        var shown = await project.SendAsync("/measurements/operating-point", Point(300, 10));

        var readings = shown.GetProperty("things").EnumerateArray().SelectMany(thing => thing.GetProperty("readings").EnumerateArray())
            .ToDictionary(reading => reading.GetProperty("name").GetString()!, reading => reading.GetProperty("value").GetDouble());
        Assert.All(readings, reading => Assert.Equal(At(reading.Key, 12), reading.Value));
        Assert.Equal(10 * 300 / 1300.0, readings["OUT"], 1e-5);
        Assert.Equal("""[{"net":"IN","volts":12}]""", shown.GetProperty("bench").GetProperty("sources").GetRawText());

        async Task<string> RefusedAsync(object request) =>
            await ProjectClient.ProblemAsync(await project.PostAsync("/measurements/operating-point", request));
        Assert.Contains("no such point", await RefusedAsync(Point(350, 10)), StringComparison.Ordinal);
        Assert.Contains("no such point", await RefusedAsync(Point(300, null)), StringComparison.Ordinal);
        Assert.Contains("changed since", await RefusedAsync(Point(300, 10, "0123")), StringComparison.Ordinal);
        Assert.Contains(
            "changed since",
            await RefusedAsync(new { all.version, changes = new[] { sweep }, at = new { x = 300, trace = 10, inputs = result.GetProperty("inputs").GetString() } }),
            StringComparison.Ordinal);
    }

    [Fact]
    public async Task Says_why_a_sweep_cannot_be_measured()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, [.. DividerParts.Take(2)]);

        var refused = await project.PostAsync("/measurements/operating-point/sweep", new { version = (int?)null, changes = Array.Empty<object>() });

        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.StartsWith("Nothing was measured. No direct current", await ProjectClient.ProblemAsync(refused), StringComparison.Ordinal);
        var setup = await SetupAsync(project);
        Assert.Equal("IN", setup.GetProperty("missing")[0].GetProperty("subject").GetString());
        Assert.Equal("temperature", setup.GetProperty("sweep").GetProperty("x").GetProperty("kind").GetString());
    }

    private static readonly object[] DividerParts =
    [
        new { type = "add_part", reference = "R1", component = "resistor", value = "3k", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
        new { type = "add_part", reference = "C1", component = "capacitor", value = "1uF", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
        new { type = "add_part", reference = "R2", component = "resistor", value = "1k", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
        new { type = "set_source", net = "IN", volts = 12 },
    ];

    private static Task<JsonElement> SetupAsync(ProjectClient project) =>
        project.SendAsync("/measurements/operating-point/sweep/setup", new { version = (int?)null, changes = Array.Empty<object>() });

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
