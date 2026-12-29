using System.Text.Json;
using Manhattan.Api.Tests.Projects;

namespace Manhattan.Api.Tests.Simulation;

public sealed class SimulationEndpointsTests(PostgresFixture postgres, NgspiceFixture ngspice)
{
    private static readonly object[] Divider =
    [
        Part("R1", "resistor", "3k", "IN", "OUT"),
        Part("R2", "resistor", "1k", "OUT", "GND"),
        Source("IN", 12),
    ];

    private static object Part(string reference, string component, string value, params string[] nets) => new
    {
        type = "add_part",
        reference,
        component,
        value,
        nets = nets.Select((net, k) => new { pin = $"{k + 1}", net }),
    };

    private static object Source(string net, double volts) =>
        new { type = "set_supply", name = net, kind = "voltage", value = volts, positive = net, negative = "GND" };

    private async Task<(ApiFactory Api, ProjectClient Project)> StartAsync(params object[] edits)
    {
        var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, edits);
        return (api, project);
    }

    /// <param name="edits">Made on the current version, 2, and not saved.</param>
    private static Task<JsonElement> MeasureAsync(ProjectClient project, params object[] edits) =>
        project.SendAsync(
            "/measurements/operating-point", new { version = (int?)null, changes = edits.Select(edit => new { edit, madeOn = 2 }) });

    /// <summary>The voltages, as "IN=12 OUT=3".</summary>
    private static string Nets(JsonElement measurement) => string.Join(
        ' ',
        measurement.GetProperty("readings").GetProperty("nets").EnumerateArray()
            .Select(net => $"{net.GetProperty("net")}={net.GetProperty("volts")}"));

    [Fact]
    public async Task Measures_small_signals_with_what_is_not_saved_and_says_how_far_it_is()
    {
        var (api, project) = await StartAsync(Divider);
        await using var _ = api;
        var ac = new
        {
            type = "set_ac",
            ac = new
            {
                from = 1,
                to = 1e6,
                points = 250,
                excitation = new { kind = "voltage", subject = "IN" },
                traces = new { kind = "resistance", subject = "R2", from = 1000, to = 5000, step = 1000 },
            },
        };

        var changes = new[] { new { edit = ac, madeOn = 2 } };

        var setup = await project.SendAsync("/measurements/ac/setup", new { version = (int?)null, changes });
        Assert.Equal(1501, setup.GetProperty("frequencies").GetInt32());
        Assert.Equal("[1000,2000,3000,4000,5000]", setup.GetProperty("traces").GetProperty("values").GetRawText());
        Assert.Equal("IN", Assert.Single(setup.GetProperty("excitations").EnumerateArray()).GetProperty("subject").GetString());
        Assert.Equal("OUT", setup.GetProperty("channels")[0].GetProperty("reading").GetString());

        var answer = await project.PostAsync("/measurements/ac", new { version = (int?)null, changes, cutoff = new { hertz = (double?)null } });
        var events = (await answer.Content.ReadAsStringAsync(TestContext.Current.CancellationToken)).Split('\n').Where(line => line.StartsWith("data: ", StringComparison.Ordinal))
            .Select(line => JsonDocument.Parse(line[6..]).RootElement).ToList();
        Assert.Equal([0, 3002, 6004, 7505], events.Select(progress => progress.GetProperty("done").GetInt32()));
        var result = events[^1].GetProperty("result");
        Assert.Equal(setup.GetProperty("inputs").GetString(), result.GetProperty("inputs").GetString());
        Assert.Equal(0.5, result.GetProperty("responses")[0].GetProperty("traces")[2].GetProperty("magnitude")[1500].GetDouble());

        var hertz = result.GetProperty("frequencies")[700];
        var point = await project.SendAsync(
            "/measurements/ac/point", new { version = (int?)null, changes, at = new { hertz, trace = 3000, inputs = result.GetProperty("inputs") } });
        Assert.Contains(point.GetProperty("things").EnumerateArray(), thing =>
            thing.GetProperty("net").GetString() == "OUT" && thing.GetProperty("readings")[0].GetProperty("value").GetDouble() == 0.5);

        var unset = await project.SendAsync("/measurements/ac/setup", new { version = (int?)null, changes = Array.Empty<object>() });
        Assert.Equal("Choose where the signal comes in. There are IN.", unset.GetProperty("problem").GetString());
        Assert.Equal(801, unset.GetProperty("frequencies").GetInt32());
        var refused = await project.PostAsync("/measurements/ac", new { version = (int?)null, changes = Array.Empty<object>() });
        Assert.StartsWith("Choose where the signal comes in", await ProjectClient.ProblemAsync(refused), StringComparison.Ordinal);
        Assert.Equal(2, (await project.GetAsync("/versions")).GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task Measures_over_the_time_with_what_is_not_saved_and_gives_every_step_of_a_part()
    {
        var (api, project) = await StartAsync(Divider);
        await using var _ = api;
        var transient = new
        {
            type = "set_transient",
            transient = new
            {
                signals = new[]
                {
                    new { kind = "voltage", subject = "IN", waveform = new { low = -4, type = "pulse", high = 4, rise = 1e-6, fall = 1e-6, width = 1e-5, period = 1e-3 } },
                },
                stop = 0.02,
                maxStep = 5e-7,
                traces = new { kind = "resistance", subject = "R2", from = 1000, to = 3000, step = 2000 },
            },
        };
        var changes = new[] { new { edit = transient, madeOn = 2 } };

        var setup = await project.SendAsync("/measurements/transient/setup", new { version = (int?)null, changes });
        Assert.Equal(JsonValueKind.Null, setup.GetProperty("problem").ValueKind);
        Assert.Equal(0.02, setup.GetProperty("time").GetProperty("stop").GetDouble());
        Assert.Equal("pulse", setup.GetProperty("transient").GetProperty("signals")[0].GetProperty("waveform").GetProperty("type").GetString());

        async Task<JsonElement> MeasureTransientAsync(object? window)
        {
            var answer = await project.PostAsync("/measurements/transient", new { version = (int?)null, changes, window });
            var events = (await answer.Content.ReadAsStringAsync(TestContext.Current.CancellationToken)).Split('\n').Where(line => line.StartsWith("data: ", StringComparison.Ordinal))
                .Select(line => JsonDocument.Parse(line[6..]).RootElement).ToList();
            Assert.Equal([0, 40_000, 80_000], events.Select(progress => progress.GetProperty("done").GetInt32()));
            return events[^1].GetProperty("result");
        }

        var result = await MeasureTransientAsync(null);
        Assert.Equal(setup.GetProperty("inputs").GetString(), result.GetProperty("inputs").GetString());
        var trace = result.GetProperty("curves")[1];
        Assert.True(trace.GetProperty("isSummary").GetBoolean());
        Assert.Equal((-2, 6), (ExtremeOf("min"), ExtremeOf("max"))); // from 12 V at rest to -4 V
        double ExtremeOf(string name) => trace.GetProperty("curves")[1].GetProperty(name).GetProperty("value").GetDouble();

        var part = (await MeasureTransientAsync(new { from = 0.002, to = 0.0021, inputs = result.GetProperty("inputs") })).GetProperty("curves")[1];
        Assert.False(part.GetProperty("isSummary").GetBoolean());

        var all = (await MeasureTransientAsync(new { from = 0, to = 0.02, inputs = result.GetProperty("inputs"), isComplete = true })).GetProperty("curves")[1];
        Assert.False(all.GetProperty("isSummary").GetBoolean());
        Assert.Equal(trace.GetProperty("steps").GetInt32(), all.GetProperty("seconds").GetArrayLength());
        Assert.Equal(2, (await project.GetAsync("/versions")).GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task Measures_a_version_and_draws_what_it_measured()
    {
        var (api, project) = await StartAsync(Divider);
        await using var _ = api;

        var answer = await MeasureAsync(project);

        var measurement = answer.GetProperty("measurement");
        Assert.Equal("valid", measurement.GetProperty("status").GetString());
        Assert.Equal(2, measurement.GetProperty("version").GetInt32());
        Assert.Equal("IN=12 OUT=3", Nets(measurement));
        Assert.Equal(
            """[{"name":"IN","kind":"voltage","volts":12,"amps":0.003,"watts":0.036}]""", measurement.GetProperty("readings").GetProperty("supplies").GetRawText());
        Assert.Contains(answer.GetProperty("drawing").GetProperty("items").EnumerateArray(), item =>
            item.GetProperty("layer").GetString() == "voltages" && item.GetProperty("net").GetString() == "OUT"
            && item.GetProperty("text").GetString() == "3 V");
    }

    [Fact]
    public async Task An_arrow_on_a_wire_points_the_way_the_current_goes()
    {
        // From the second pin of R1 down to that of R2.
        var (api, project) = await StartAsync(
            new { type = "add_part", reference = "R1", component = "resistor", value = "3k", x = 0, y = 0, nets = new[] { new { pin = "1", net = "IN" } } },
            new { type = "add_part", reference = "R2", component = "resistor", value = "1k", x = 0, y = 10, nets = new[] { new { pin = "1", net = "GND" } } },
            new { type = "set_wires", wires = new[] { new[] { new[] { 2, 0 }, new[] { 2, 10 } } } },
            Source("IN", 12));
        await using var _ = api;

        async Task<double> LengthDownAsync(double volts)
        {
            var arrow = (await MeasureAsync(project, Source("IN", volts))).GetProperty("drawing").GetProperty("items").EnumerateArray()
                .Single(item => item.GetProperty("type").GetString() == "path" && item.GetProperty("layer").GetString() == "currents"
                    && item.GetProperty("net").GetString() == "R1.2");
            var corners = arrow.GetProperty("lines")[0];
            return corners[1][1].GetDouble() - corners[0][1].GetDouble();
        }

        Assert.True(await LengthDownAsync(12.5) > 0);
        Assert.True(await LengthDownAsync(-5) < 0);
    }

    [Fact]
    public async Task Every_stretch_of_wire_has_its_own_current_and_every_net_one_voltage()
    {
        // From IN down through R1, and then through R2 and R3 beside each other to ground.
        object At(string reference, string value, int x, int y) =>
            new { type = "add_part", reference, component = "resistor", value, x, y, rotation = 90 };
        int[][] Line(params int[][] points) => points;
        var (api, project) = await StartAsync(
            At("R1", "2k", 0, 10),
            At("R2", "4k", 0, 20),
            At("R3", "4k", 10, 20),
            new { type = "set_wires", wires = new[] { Line([0, 2], [0, 8]), Line([0, 12], [0, 18]), Line([0, 14], [10, 14], [10, 18]) } },
            new
            {
                type = "set_labels",
                labels = new object[] { new { name = "IN", x = 0, y = 2 }, new { name = "GND", x = 0, y = 22 }, new { name = "GND", x = 10, y = 22 } },
            },
            Source("IN", 12));
        await using var _ = api;

        var answer = await MeasureAsync(project);

        var stretches = answer.GetProperty("stretches").EnumerateArray()
            .Select(wire => $"{string.Join(',', wire.GetProperty("parts").EnumerateArray())}: {wire.GetProperty("volts")} V, {wire.GetProperty("amps")} A, {wire.GetProperty("currentReading")}");
        Assert.Equal(["R1: 12 V, 0.003 A, I(R1)", "R1: 6 V, 0.003 A, I(R1)", "R2: 6 V, 0.0015 A, I(R2)", "R3: 6 V, 0.0015 A, I(R3)"], stretches.Order());
        IEnumerable<string?> TextsOn(string layer) => answer.GetProperty("drawing").GetProperty("items").EnumerateArray()
            .Where(item => item.GetProperty("type").GetString() == "text" && item.GetProperty("layer").GetString() == layer)
            .Select(item => item.GetProperty("text").GetString()).Order();
        Assert.Equal(["1.5 mA", "1.5 mA", "3 mA", "3 mA"], TextsOn("currents"));
        Assert.Equal(["12 V", "6 V"], TextsOn("voltages"));
    }

    [Fact]
    public async Task Every_reading_has_a_name_to_find_it_by()
    {
        var (api, project) = await StartAsync(
        [
            .. Divider,
            Part("RV1", "trimmer", "1k", "IN", "OUT", "GND"),
            Part("C1", "capacitor", "1uF", "IN", "OUT"),
            Part("Q1", "npn-cbe", "BC546", "IN", "OUT", "E"),
            Part("Q2", "npn-cbe", "BC546", "IN", "GND", "GND"),
            Part("R3", "resistor", "1k", "E", "GND"),
            new { type = "set_trimmer", reference = "RV1", percent = 50 },
            new { type = "set_model", value = "BC546", text = ".model BC546 NPN(IS=1e-14 BF=200)", origin = "Test" },
        ]);
        await using var _ = api;

        var things = (await MeasureAsync(project)).GetProperty("things").EnumerateArray().ToList();
        var readings = things.SelectMany(thing => thing.GetProperty("readings").EnumerateArray())
            .ToDictionary(reading => reading.GetProperty("name").GetString()!);

        Assert.Equal(12, readings["IN"].GetProperty("value").GetDouble());
        Assert.Equal(200, readings["β(Q1)"].GetProperty("value").GetDouble(), 1);
        Assert.Equal(JsonValueKind.Null, readings["β(Q2)"].GetProperty("value").ValueKind);
        Assert.Subset(
            readings.Keys.ToHashSet(),
            new HashSet<string> { "IN.Voltage", "IN.Current", "IN.Power", "Ic(Q1)", "Ib(Q1)", "Vce(Q1)", "Vbe(Q1)", "P(Q1)", "I(R3)", "V(C1)", "I(RV1.1-2)" });
        Assert.Equal("RV1", things.Single(thing => thing.GetProperty("name").GetString() == "RV1.1-2").GetProperty("part").GetString());
    }

    [Fact]
    public async Task A_temporary_change_is_measured_and_not_saved()
    {
        var (api, project) = await StartAsync(Divider);
        await using var _ = api;

        var answer = await MeasureAsync(project, Source("IN", 6), new { type = "set_value", reference = "R2", value = "3k" });
        var tried = answer.GetProperty("measurement");

        Assert.Equal("IN=6 OUT=3", Nets(tried));
        Assert.Equal(6, Assert.Single(answer.GetProperty("bench").GetProperty("supplies").EnumerateArray()).GetProperty("value").GetDouble());
        Assert.Equal("set_supply", tried.GetProperty("temporary")[0].GetProperty("type").GetString());
        Assert.Equal("IN=12 OUT=3", Nets((await MeasureAsync(project)).GetProperty("measurement")));
        Assert.Equal(2, (await project.GetAsync("/versions")).GetProperty("version").GetInt32());
        Assert.Equal("R1=3k R2=1k", await project.PartsAsync());
    }

    [Fact]
    public async Task Says_what_is_missing_instead_of_measuring()
    {
        var (api, project) = await StartAsync([.. Divider, Part("C1", "capacitor", "1uF", "VIN", "OUT"), Part("Q1", "npn-cbe", "BC546", "IN", "OUT", "GND")]);
        await using var _ = api;

        var measurement = (await MeasureAsync(project)).GetProperty("measurement");

        Assert.Equal("notMeasured", measurement.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, measurement.GetProperty("readings").ValueKind);
        Assert.Equal(
            ["model BC546", "bench VIN"],
            measurement.GetProperty("missing").EnumerateArray().Select(gap => $"{gap.GetProperty("kind")} {gap.GetProperty("subject")}"));

        var fixedUp = (await MeasureAsync(
            project, Source("VIN", 0), new { type = "set_model", value = "BC546", text = ".model BC546 NPN(IS=1e-14)", origin = "Test" }))
            .GetProperty("measurement");
        Assert.Equal("valid", fixedUp.GetProperty("status").GetString());
    }

    [Fact]
    public async Task The_bench_is_part_of_the_design_and_its_history()
    {
        var (api, project) = await StartAsync([.. Divider, Part("RV1", "trimmer", "10k", "IN", "OUT", "GND")]);
        await using var _ = api;
        await project.EditAsync(
            2, new { type = "set_trimmer", reference = "RV1", percent = 80 }, new { type = "set_environment", celsius = 40 }, new { type = "remove_supply", name = "IN" });

        var bench = (await MeasureAsync(project)).GetProperty("bench");
        Assert.Equal("""[{"reference":"RV1","value":"10k","percent":80}]""", bench.GetProperty("trimmers").GetRawText());
        Assert.Equal(40, bench.GetProperty("environment").GetProperty("celsius").GetDouble());
        Assert.Empty(bench.GetProperty("supplies").EnumerateArray());

        await project.ChangeAsync("/undo", 3);
        bench = (await MeasureAsync(project)).GetProperty("bench");
        Assert.Equal("IN", Assert.Single(bench.GetProperty("supplies").EnumerateArray()).GetProperty("name").GetString());
        Assert.Equal("""[{"reference":"RV1","value":"10k","percent":null}]""", bench.GetProperty("trimmers").GetRawText());
        Assert.Equal(JsonValueKind.Null, bench.GetProperty("environment").ValueKind);
    }
}
