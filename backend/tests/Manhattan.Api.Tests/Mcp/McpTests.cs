using System.Net.Http.Json;
using System.Text.Json;
using Manhattan.Api.Tests.Simulation;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using SkiaSharp;

namespace Manhattan.Api.Tests.Mcp;

/// <summary>What an AI assistant does, through a real MCP client.</summary>
public sealed class McpTests(PostgresFixture postgres, NgspiceFixture ngspice)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Makes_a_design_from_nothing_to_a_board_without_problems()
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Divider" });

        var drawn = await CallAsync(mcp, "edit_design", new
        {
            project = "divider",
            version = 1,
            summary = "Draw the divider",
            edits = new object[]
            {
                new { type = "add_part", reference = "R1", component = "resistor", value = "10k", footprint = "Axial-10.16", x = 10, y = 10, nets = new[] { new { pin = "1", net = "IN" } } },
                new { type = "add_part", reference = "R2", component = "resistor", value = "1k", footprint = "Axial-10.16", x = 20, y = 10, nets = new[] { new { pin = "2", net = "GND" } } },
                new { type = "add_wires", wires = new[] { new[] { new[] { 12, 10 }, new[] { 18, 10 } } } },
            },
        });
        Assert.Equal(2, drawn.GetProperty("version").GetInt32());
        Assert.Empty(drawn.GetProperty("schematicProblems").EnumerateArray());

        var built = await CallAsync(mcp, "edit_design", new
        {
            project = "Divider",
            version = 2,
            summary = "Lay out the board",
            edits = new object[]
            {
                new { type = "update_board" },
                new { type = "set_island", net = "IN", rects = new[] { new[] { 0, 0, 10, 10 } } },
                new { type = "set_island", net = "R1.2", rects = new[] { new[] { 10, 0, 10, 10 } } },
                new { type = "set_island", net = "GND", rects = new[] { new[] { 20, 0, 10, 10 } } },
                new { type = "move_part", reference = "R1", x = 10, y = 5 },
                new { type = "move_part", reference = "R2", x = 20, y = 5 },
            },
        });
        Assert.Equal(3, built.GetProperty("version").GetInt32());
        Assert.Empty(built.GetProperty("boardProblems").EnumerateArray());
        Assert.Empty(built.GetProperty("pinsToUpdate").EnumerateArray());

        // Over HTTP it is the same design.
        var id = built.GetProperty("projectId").GetGuid();
        var board = await (await api.SignInAsync()).GetFromJsonAsync<JsonElement>($"/api/projects/{id}/board", Token);
        Assert.Equal(["GND", "IN", "R1.2"], board.GetProperty("islands").EnumerateArray().Select(island => island.GetProperty("net").GetString()));

        // One undo takes the whole layout back.
        var undone = await CallAsync(mcp, "undo", new { project = "Divider", version = 3 });
        Assert.Equal("Draw the divider", undone.GetProperty("summary").GetString());
        Assert.Empty((await CallAsync(mcp, "get_board", new { project = "Divider" })).GetProperty("islands").EnumerateArray());
    }

    [Fact]
    public async Task Sees_in_a_picture_what_is_wrong()
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(mcp, 1, new { type = "add_part", reference = "R1", component = "resistor", x = 5, y = 5 });
        await EditAsync(mcp, 2, new { type = "set_no_connects", reference = "R1", pins = new[] { "1", "2" } });

        var withOpenPins = await ScreenshotAsync(mcp, new { project = "Test", view = "schematic", version = 2 });
        var withoutOpenPins = await ScreenshotAsync(mcp, new { project = "Test", view = "schematic" });
        var body = await ScreenshotAsync(mcp, new { project = "Test", view = "schematic", version = 2, region = new[] { 4, 4, 2, 2 } });

        Assert.True(HasRed(withOpenPins));
        Assert.False(HasRed(withoutOpenPins));
        Assert.False(HasRed(body));
    }

    [Fact]
    public async Task Uses_a_component_of_its_own()
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });

        // Without a drawing it gets a box with the pin names.
        await EditAsync(
            mcp,
            1,
            new
            {
                type = "define_component",
                component = new
                {
                    id = "regulator",
                    name = "Regulator",
                    pins = new[]
                    {
                        new { number = "1", name = "IN", x = -3, y = 0, direction = "left" },
                        new { number = "2", name = "GND", x = 0, y = 3, direction = "down" },
                        new { number = "3", name = "OUT", x = 3, y = 0, direction = "right" },
                    },
                    footprints = Array.Empty<object>(),
                },
            },
            new { type = "add_part", reference = "U1", component = "regulator" });

        var component = await CallAsync(mcp, "get_component", new { component = "regulator", project = "Test" });
        Assert.Equal(
            ["IN", "GND", "OUT"],
            component.GetProperty("graphics").EnumerateArray()
                .Where(graphic => graphic.GetProperty("type").GetString() == "text")
                .Select(graphic => graphic.GetProperty("text").GetString()));

        // What get_component answers can go straight back in.
        await EditAsync(mcp, 2, new { type = "define_component", component });
        Assert.Equal(
            component.GetRawText(),
            (await CallAsync(mcp, "get_component", new { component = "regulator", project = "Test" })).GetRawText());
    }

    [Fact]
    public async Task Changes_wires_and_labels_one_by_one()
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        int[][] corner = [[0, 0], [4, 0], [4, 3]];
        await EditAsync(
            mcp,
            1,
            new { type = "add_wires", wires = new[] { corner } },
            new { type = "add_labels", labels = new object[] { new { name = "A", x = 0, y = 0 }, new { name = "GND", x = 4, y = 3 } } });

        await EditAsync(
            mcp,
            2,
            new { type = "remove_wires", wires = new[] { new[] { new[] { 4, 3 }, new[] { 4, 0 } } } },
            new { type = "remove_labels", positions = new[] { new[] { 4, 3 } } });

        var schematic = await CallAsync(mcp, "get_schematic", new { project = "Test" });
        Assert.Equal("""[{"net":"A","points":[[0,0],[4,0]]}]""", schematic.GetProperty("wires").GetRawText());
        Assert.Equal("""[{"name":"A","x":0,"y":0,"style":"name","rotation":0}]""", schematic.GetProperty("labels").GetRawText());
    }

    [Theory]
    [InlineData("""{ "type": "set_value", "ref": "R1", "value": "1k" }""", "At $[0].ref: There is no field \"ref\" here. The fields are reference, value.")]
    [InlineData("""{ "type": "set_value", "value": "1k" }""", "At $[0]: A field is missing: 'reference'.")]
    [InlineData("""{ "type": "set_valeu" }""", "At $[0]: There is no type \"set_valeu\" here. The types of edits are add_part,")]
    [InlineData("""{ "reference": "R1" }""", "At $[0]: \"type\" is missing. The types of edits are add_part,")]
    [InlineData("""{ "type": "add_labels", "labels": [{ "name": "A", "x": 1.5, "y": 0 }] }""", "At $[0].labels[0].x: This has to be a whole number.")]
    [InlineData("""{ "type": "add_labels", "labels": [{ "name": "A", "x": 1, "y": 0, "style": "big" }] }""", "This has to be one of name, flag, ground, power, terminal.")]
    [InlineData("""{ "type": "add_wires", "wires": [[[0, 0], [1, 1]]] }""", "Edit 1 of 1 (add_wires): A wire from (0, 0) to (1, 1) is not possible: wires are horizontal or vertical.")]
    [InlineData("""{ "type": "set_value", "reference": "R1", "value": "1k" }""", "Edit 1 of 1 (set_value): There is no part \"R1\": the design is empty.")]
    public async Task Says_what_is_wrong_with_an_edit(string edit, string explanation)
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });

        var answer = await TryAsync(
            mcp, "edit_design", new { project = "Test", version = 1, summary = "Try", edits = new[] { JsonDocument.Parse(edit).RootElement } });

        Assert.True(answer.IsError);
        Assert.Contains(explanation, TextOf(answer), StringComparison.Ordinal);
        Assert.EndsWith("Nothing was changed.", TextOf(answer), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Who_is_looking_hears_of_every_change()
    {
        await using var api = new ApiFactory(postgres);
        var viewer = await api.SignInAsync();
        using var events = new StreamReader(await viewer.GetStreamAsync("/api/events", Token));
        async Task<string?> NextAsync()
        {
            var line = await events.ReadLineAsync(Token).AsTask().WaitAsync(TimeSpan.FromSeconds(10), Token);
            return line is null || line.StartsWith("data: ", StringComparison.Ordinal) ? line : await NextAsync();
        }

        Assert.Equal("""data: {"projectId":null}""", await NextAsync());

        await using var mcp = await api.ConnectAssistantAsync();
        var created = await CallAsync(mcp, "create_project", new { name = "Test" });
        var changed = $$"""data: {"projectId":"{{created.GetProperty("id").GetString()}}"}""";
        Assert.Equal(changed, await NextAsync());

        // A refused change is not one: what comes next is the undo and the new name, and then of another project.
        await EditAsync(mcp, 1, new { type = "add_part", reference = "R1", component = "resistor" });
        Assert.True((await TryAsync(mcp, "undo", new { project = "Test", version = 1 })).IsError);
        await CallAsync(mcp, "undo", new { project = "Test", version = 2 });
        await CallAsync(mcp, "rename_project", new { project = "Test", name = "Amp" });
        await CallAsync(mcp, "create_project", new { name = "Other" });
        Assert.Equal([changed, changed, changed], [await NextAsync(), await NextAsync(), await NextAsync()]);
        Assert.NotEqual(changed, await NextAsync());
    }

    [Fact]
    public async Task Says_which_projects_there_are()
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Amp" });

        Assert.Equal(
            "There is no project \"Radio\". There are: \"Amp\".",
            TextOf(await TryAsync(mcp, "get_schematic", new { project = "Radio" })));

        await CallAsync(mcp, "create_project", new { name = "amp" });
        Assert.StartsWith(
            "There are 2 projects called \"Amp\". Use the id of the one you mean: ",
            TextOf(await TryAsync(mcp, "get_schematic", new { project = "Amp" })),
            StringComparison.Ordinal);
    }

    [Fact]
    public async Task Puts_a_circuit_on_the_bench_and_measures_it()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "3k", x = 5, y = 5, nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
            new { type = "add_part", reference = "RV1", component = "trimmer", value = "1k", x = 15, y = 5, nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "W" }, new { pin = "3", net = "GND" } } });

        var bench = await CallAsync(mcp, "get_bench", new { project = "Test" });
        Assert.Equal("The position of RV1 is not set.", bench.GetProperty("missing")[0].GetProperty("message").GetString());

        await EditAsync(mcp, 2, new { type = "set_supply", name = "IN", kind = "voltage", value = 12, positive = "IN", negative = "GND" }, new { type = "set_trimmer", reference = "RV1", percent = 50 });
        var measured = await CallAsync(mcp, "measure_operating_point", new { project = "Test" });
        Assert.Equal(1.5, VoltsAtWiper(measured));
        var tried = await CallAsync(
            mcp, "measure_operating_point", new { project = "Test", temporary = new[] { new { type = "set_trimmer", reference = "RV1", percent = 0 } } });
        Assert.Equal(3, VoltsAtWiper(tried), 1e-5);

        var trimmed = new { x = new { kind = "trimmer", subject = "RV1", from = 0, to = 100, step = 1 } };
        var swept = await CallAsync(mcp, "measure_sweep", new { project = "Test", sweep = trimmed, readings = new[] { "W", "W / IN.Current" } });
        Assert.Equal("RV1", swept.GetProperty("x").GetProperty("name").GetString());
        var columns = swept.GetProperty("columns").EnumerateArray().ToList();
        Assert.Equal(["V", "Ω"], columns.Select(column => column.GetProperty("unit").GetString()));
        Assert.Equal([1.5, 500], columns.Select(column => column.GetProperty("values")[50].GetDouble()), (a, b) => Math.Abs(a - b) < 1e-3);
        Assert.Contains("There is no reading \"X\"", TextOf(await TryAsync(mcp, "measure_sweep", new { project = "Test", sweep = trimmed, readings = new[] { "X" } })), StringComparison.Ordinal);

        // Without a sweep it goes along the sweeper on the bench, and gives what the plotter shows.
        Assert.Contains("There is no sweeper", TextOf(await TryAsync(mcp, "measure_sweep", new { project = "Test" })), StringComparison.Ordinal);
        await EditAsync(
            mcp,
            3,
            new { type = "set_sweeper", name = "S1", quantity = "voltage", start = 0, end = 8, points = 5 },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 12, positive = "IN", negative = "GND", formula = "S1.Value / 2" },
            new { type = "set_plotter", name = "P1", x = "S1.Value", y = "IN.Voltage / IN.Current" });
        swept = await CallAsync(mcp, "measure_sweep", new { project = "Test" });
        Assert.Equal([0, 2, 4, 6, 8], swept.GetProperty("x").GetProperty("values").EnumerateArray().Select(value => value.GetDouble()));
        Assert.Equal(["S1.Value", "IN.Voltage / IN.Current"], swept.GetProperty("columns").EnumerateArray().Select(column => column.GetProperty("name").GetString()));
        Assert.Equal(4000, swept.GetProperty("columns")[1].GetProperty("values")[4].GetDouble(), 1e-3);

        using var plain = await ScreenshotAsync(mcp, new { project = "Test", view = "schematic" });
        using var withReadings = await ScreenshotAsync(mcp, new { project = "Test", view = "simulation" });
        Assert.False(HasVoltages(plain));
        Assert.True(HasVoltages(withReadings));

        static double VoltsAtWiper(JsonElement measurement) => measurement.GetProperty("readings").GetProperty("nets").EnumerateArray()
            .Single(net => net.GetProperty("net").GetString() == "W").GetProperty("volts").GetDouble();
        static bool HasVoltages(SKBitmap image) => image.Pixels.Any(pixel => pixel is { Red: < 30, Green: > 115 and < 140, Blue: > 50 and < 75 });
    }

    [Fact]
    public async Task Measures_a_frequency_response_once_somebody_chose_where_the_signal_comes_in()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "1k", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
            new { type = "add_part", reference = "C1", component = "capacitor", value = "159nF", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 0, positive = "IN", negative = "GND" });

        Assert.Contains("Choose where the signal comes in. There are IN.", TextOf(await TryAsync(mcp, "measure_frequency_response", new { project = "Test" })), StringComparison.Ordinal);

        var setup = new { type = "set_ac", ac = new { from = 10, to = 1e6, points = 100, excitation = new { kind = "voltage", subject = "IN" } } };
        await EditAsync(mcp, 2, setup, new { type = "set_ac_channels", channels = new[] { new { reading = "OUT", reference = "IN", quantity = "gain" } } });
        var bench = await CallAsync(mcp, "get_bench", new { project = "Test" });
        Assert.Equal("IN", bench.GetProperty("ac").GetProperty("excitation").GetProperty("subject").GetString());
        Assert.Equal("gain", bench.GetProperty("acChannels")[0].GetProperty("quantity").GetString());

        var measured = await CallAsync(mcp, "measure_frequency_response", new { project = "Test", cutoff = new { hertz = 10 } });

        // Of 501 frequencies a model gets a summary, with the ends; the −3 dB point is of all of them.
        var frequencies = measured.GetProperty("frequencies").EnumerateArray().Select(frequency => frequency.GetDouble()).ToArray();
        Assert.Equal(501, measured.GetProperty("measured").GetInt32());
        Assert.InRange(frequencies.Length, 100, 220);
        Assert.Equal([10, 1e6], [frequencies[0], frequencies[^1]]);
        var curves = Assert.Single(measured.GetProperty("responses").EnumerateArray()).GetProperty("traces")[0];
        Assert.Equal(frequencies.Length, curves.GetProperty("gain").GetArrayLength());
        Assert.False(curves.TryGetProperty("phase", out _));
        Assert.Equal(1001, Assert.Single(curves.GetProperty("cutoff").GetProperty("points").EnumerateArray()).GetDouble(), 0.5);

        var detail = await CallAsync(mcp, "measure_frequency_response", new { project = "Test", from = 500, to = 2000 });
        Assert.All(detail.GetProperty("frequencies").EnumerateArray(), frequency => Assert.InRange(frequency.GetDouble(), 500, 2000));
        Assert.Equal(61, detail.GetProperty("frequencies").GetArrayLength());

        var tried = await CallAsync(mcp, "measure_frequency_response", new
        {
            project = "Test",
            temporary = new object[]
            {
                new
                {
                    type = "set_ac",
                    ac = new
                    {
                        from = 1e3,
                        to = 1e4,
                        points = 1,
                        excitation = new { kind = "voltage", subject = "IN" },
                        traces = new { kind = "capacitance", subject = "C1", from = 1e-7, to = 2e-7, step = 1e-7 },
                    },
                },
            },
        });
        Assert.Equal("[1E-07,2E-07]", tried.GetProperty("traces").GetProperty("values").GetRawText().Replace("0.0000001", "1E-07", StringComparison.Ordinal).Replace("0.0000002", "2E-07", StringComparison.Ordinal));
        Assert.Equal(2, tried.GetProperty("responses")[0].GetProperty("traces").GetArrayLength());
    }

    [Fact]
    public async Task Measures_over_the_time_once_somebody_chose_a_signal()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "1k", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
            new { type = "add_part", reference = "C1", component = "capacitor", value = "1nF", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 0, positive = "IN", negative = "GND" });
        Assert.Contains("Choose a signal first, for IN.", TextOf(await TryAsync(mcp, "measure_transient", new { project = "Test" })), StringComparison.Ordinal);

        await EditAsync(
            mcp,
            2,
            new
            {
                type = "set_transient",
                transient = new { signals = new[] { new { kind = "voltage", subject = "IN", waveform = new { type = "square", low = 0, high = 5, hertz = 1e5, rise = 1e-8, fall = 1e-8 } } } },
            },
            new { type = "set_transient_channels", channels = new[] { new { reading = "I(C1)" } } });
        var bench = await CallAsync(mcp, "get_bench", new { project = "Test" });
        Assert.Equal("square", bench.GetProperty("transient").GetProperty("signals")[0].GetProperty("waveform").GetProperty("type").GetString());

        var measured = await CallAsync(mcp, "measure_transient", new { project = "Test" });
        var trace = measured.GetProperty("curves")[0];
        Assert.InRange(trace.GetProperty("seconds").GetArrayLength(), 50, 220);
        var current = Assert.Single(trace.GetProperty("curves").EnumerateArray());
        Assert.Equal(0.005, current.GetProperty("max").GetProperty("value").GetDouble(), 1e-4);
        Assert.Equal(0.01, current.GetProperty("measurements").GetProperty("peakToPeak").GetDouble(), 2e-4);
        Assert.Equal(1e5, current.GetProperty("measurements").GetProperty("hertz").GetDouble(), 10);

        var part = await CallAsync(mcp, "measure_transient", new { project = "Test", from = 5e-6, to = 5.2e-6 });
        Assert.InRange(part.GetProperty("curves")[0].GetProperty("seconds")[1].GetDouble(), 5e-6, 5.1e-6);

        // Three periods are too few for a spectrum. With the Stop that the answer gives there is one.
        await EditAsync(mcp, 3, new { type = "set_spectrum", spectrum = new { periods = 10 } }, new { type = "set_transient_channels", channels = new[] { new { reading = "IN" } } });
        var tooShort = (await CallAsync(mcp, "measure_spectrum", new { project = "Test" })).GetProperty("spectrum").GetProperty("traces")[0];
        var longer = new
        {
            type = "set_transient",
            transient = new
            {
                signals = new[] { new { kind = "voltage", subject = "IN", waveform = new { type = "square", low = 0, high = 5, hertz = 1e5, rise = 1e-8, fall = 1e-8 } } },
                stop = tooShort.GetProperty("problem").GetProperty("stop").GetDouble(),
            },
        };
        var spectrum = (await CallAsync(mcp, "measure_spectrum", new { project = "Test", temporary = new[] { longer } })).GetProperty("spectrum").GetProperty("traces")[0];
        Assert.Equal(10, spectrum.GetProperty("stretch").GetProperty("periods").GetInt32());
        var harmonics = spectrum.GetProperty("curves")[0].GetProperty("harmonics");
        Assert.Equal(-9.54, harmonics[1].GetProperty("decibels").GetDouble(), 0.01);
        Assert.False(harmonics[1].GetProperty("isBelowLimit").GetBoolean());

        // A square has no even harmonics: what is said of the second is only the limit, and it says so.
        Assert.True(harmonics[0].GetProperty("isBelowLimit").GetBoolean());
        Assert.False(harmonics[0].TryGetProperty("rms", out _));
    }

    [Fact]
    public async Task Sees_any_point_of_a_measurement_in_the_schematic_and_what_a_change_would_do()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "1k", x = 10, y = 10, nets = new[] { new { pin = "1", net = "IN" } } },
            new { type = "add_part", reference = "C1", component = "capacitor", value = "159nF", x = 20, y = 10, nets = new[] { new { pin = "2", net = "GND" } } },
            new { type = "add_wires", wires = new[] { new[] { new[] { 12, 10 }, new[] { 19, 10 } } } },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 1, positive = "IN", negative = "GND" },
            new { type = "set_ac", ac = new { from = 10, to = 1e5, points = 10, excitation = new { kind = "voltage", subject = "IN" } } },
            new
            {
                type = "set_transient",
                transient = new { signals = new[] { new { kind = "voltage", subject = "IN", waveform = new { type = "sine", offset = 0, amplitude = 1, hertz = 1e3 } } } },
            });

        var resting = await ScreenshotAsync(mcp, new { project = "Test", view = "simulation" });
        var other = await ScreenshotAsync(mcp, new { project = "Test", view = "simulation", temporary = new[] { new { type = "set_supply", name = "IN", kind = "voltage", value = 3, positive = "IN", negative = "GND" } } });
        var swept = await ScreenshotAsync(mcp, new { project = "Test", view = "simulation", at = new { x = 3, sweep = new { x = new { kind = "voltage", subject = "IN", from = 0, to = 5, step = 1 } } } });
        Assert.NotEqual(resting.Pixels, other.Pixels);
        Assert.Equal(other.Pixels, swept.Pixels);

        var heard = await ScreenshotAsync(mcp, new { project = "Test", view = "simulation", at = new { hertz = 1000 } });
        var moment = await ScreenshotAsync(mcp, new { project = "Test", view = "simulation", at = new { seconds = 2.5e-4 } });
        Assert.NotEqual(resting.Pixels, heard.Pixels);
        Assert.NotEqual(heard.Pixels, moment.Pixels);

        var dark = await ScreenshotAsync(mcp, new { project = "Test", view = "schematic", theme = "dark" });
        Assert.True(dark.GetPixel(dark.Width / 2, dark.Height - 2).Red < 40);

        Assert.Contains("view simulation", TextOf(await TryAsync(mcp, "screenshot", new { project = "Test", view = "schematic", at = new { hertz = 1000 } })), StringComparison.Ordinal);
        Assert.Contains("one of x, hertz and seconds", TextOf(await TryAsync(mcp, "screenshot", new { project = "Test", view = "simulation", at = new { hertz = 1000, seconds = 1e-3 } })), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Sees_the_graph_of_every_measurement()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "1k", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
            new { type = "add_part", reference = "D1", component = "diode", value = "1N4148", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
            new { type = "add_part", reference = "C1", component = "capacitor", value = "159nF", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
            new { type = "set_model", value = "1N4148", origin = "A test", text = ".model 1N4148 D(IS=2.52n RS=0.568 N=1.752 CJO=4p M=0.4 TT=20n)" },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 0, positive = "IN", negative = "GND" },
            new { type = "set_ac", ac = new { from = 10, to = 1e6, points = 50, excitation = new { kind = "voltage", subject = "IN" } } },
            new { type = "set_ac_channels", channels = new[] { new { reading = "OUT", reference = "IN", quantity = "gain" }, new { reading = "OUT", reference = "IN", quantity = "phase" } } },
            new
            {
                type = "set_transient",
                transient = new { signals = new[] { new { kind = "voltage", subject = "IN", waveform = new { type = "sine", offset = 0, amplitude = 2, hertz = 1e3 } } }, stop = 0.02 },
            },
            new { type = "set_transient_channels", channels = new[] { new { reading = "IN" }, new { reading = "OUT" } } });

        var sweep = new { x = new { kind = "voltage", subject = "IN", from = -2, to = 2, step = 0.05 } };
        foreach (var analysis in new object[]
            {
                new { project = "Test", analysis = "sweep", sweep, channels = new[] { "OUT", "I(R1)" } },
                new { project = "Test", analysis = "frequencyResponse" },
                new { project = "Test", analysis = "transient" },
                new { project = "Test", analysis = "spectrum" },
            })
        {
            var (image, caption) = await PlotAsync(mcp, analysis);
            Assert.Equal((1200, 675), (image.Width, image.Height));
            Assert.Contains("version 2", caption, StringComparison.Ordinal);
        }

        var (dark, _) = await PlotAsync(mcp, new { project = "Test", analysis = "transient", channels = new[] { "OUT" }, x = new[] { 0.01, 0.012 }, width = 600, height = 400, theme = "dark" });
        Assert.Equal((600, 400), (dark.Width, dark.Height));
        Assert.True(dark.GetPixel(2, 2).Red < 40);

        Assert.Contains("two axes", TextOf(await TryAsync(mcp, "plot", new { project = "Test", analysis = "transient", channels = new[] { "OUT", "I(R1)", "P(R1)" } })), StringComparison.Ordinal);

        var (_, along) = await PlotAsync(
            mcp,
            new
            {
                project = "Test",
                analysis = "sweep",
                sweep,
                along = "I(R1)",
                channels = new[] { "P(R1)" },
                logX = true,
                logY = true,
            });
        Assert.Contains("x: I(R1) (A), logarithmic.", along, StringComparison.Ordinal);
        Assert.Contains("(W), logarithmic: P(R1).", along, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Fills_in_what_parts_can_take_and_hears_which_get_too_much()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });
        await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "100", nets = new[] { new { pin = "1", net = "A" }, new { pin = "2", net = "GND" } } },
            new { type = "add_part", reference = "Q1", component = "npn-ecb", value = "BD139", footprint = "TO-92", nets = new[] { new { pin = "1", net = "GND" }, new { pin = "2", net = "A" }, new { pin = "3", net = "GND" } } },
            new { type = "set_supply", name = "A", kind = "voltage", value = 10, positive = "A", negative = "GND" },
            new { type = "set_model", value = "BD139", text = ".model BD139 NPN(IS=1e-14 BF=100)", origin = "Test" });

        JsonElement PartOf(JsonElement limits, string reference) =>
            limits.GetProperty("parts").EnumerateArray().Single(part => part.GetProperty("reference").GetString() == reference);
        var before = await CallAsync(mcp, "get_limits", new { project = "Test" });
        Assert.Equal("""["power","voltage"]""", PartOf(before, "R1").GetProperty("notSet").GetRawText());

        var power = new { kind = "power", max = 0.25, page = 2, at = new { celsius = 70, of = "ambient", zeroAt = 155 } };
        await EditAsync(
            mcp,
            2,
            new { type = "use_limits", references = new[] { "R1" }, limits = "Metal film" },
            new { type = "set_limits", name = "Metal film", set = new { source = "Vishay MRS25", limits = new[] { power } } },
            new
            {
                type = "set_limits",
                name = "BD139",
                set = new { value = "BD139", manufacturer = "onsemi", packages = new[] { "TO-126" }, source = "onsemi BD139/D rev. 3", limits = new[] { new { kind = "collectorCurrent", max = 1.5 } } },
            });

        var after = await CallAsync(mcp, "get_limits", new { project = "Test" });
        Assert.Equal("""["voltage"]""", PartOf(after, "R1").GetProperty("notSet").GetRawText());
        Assert.Contains("in TO-92, and its limits are for TO-126", PartOf(after, "Q1").GetProperty("warning").GetString(), StringComparison.Ordinal);

        var measured = await CallAsync(mcp, "measure_operating_point", new { project = "Test" });
        Assert.Equal("valid", measured.GetProperty("status").GetString());
        var exceeded = Assert.Single(measured.GetProperty("limits").GetProperty("exceeded").EnumerateArray());
        Assert.Equal("R1 power 1 0.25", $"{exceeded.GetProperty("part")} {exceeded.GetProperty("kind")} {exceeded.GetProperty("actual")} {exceeded.GetProperty("allowed")}");
        Assert.Single(measured.GetProperty("limits").GetProperty("coverage").GetProperty("warnings").EnumerateArray());
    }

    [Fact]
    public async Task Hears_which_footprints_are_still_to_be_chosen_and_can_measure_without()
    {
        await using var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        await using var mcp = await api.ConnectAssistantAsync();
        await CallAsync(mcp, "create_project", new { name = "Test" });

        var drawn = await EditAsync(
            mcp,
            1,
            new { type = "add_part", reference = "R1", component = "resistor", value = "3k", nets = new[] { new { pin = "1", net = "IN" }, new { pin = "2", net = "OUT" } } },
            new { type = "add_part", reference = "RL", component = "resistor", value = "1k", nets = new[] { new { pin = "1", net = "OUT" }, new { pin = "2", net = "GND" } } },
            new { type = "keep_off_board", references = new[] { "RL" } },
            new { type = "set_supply", name = "IN", kind = "voltage", value = 12, positive = "IN", negative = "GND" });

        Assert.Equal(
            "Not on the board, as the footprint is not chosen yet: R1. Choose from Axial-10.16, Axial-7.62, 1206, 0805, 0603, or keep off the board.",
            Assert.Single(drawn.GetProperty("boardProblems").EnumerateArray()).GetString());
        var board = await CallAsync(mcp, "get_board", new { project = "Test" });
        Assert.Equal("""["R1"] ["RL"]""", $"{board.GetProperty("partsWithoutFootprint").GetRawText()} {board.GetProperty("partsNotOnBoard").GetRawText()}");
        var parts = (await CallAsync(mcp, "get_schematic", new { project = "Test" })).GetProperty("parts").EnumerateArray();
        Assert.Equal([true, false], parts.Select(part => part.GetProperty("needsFootprint").GetBoolean()));
        Assert.Equal("valid", (await CallAsync(mcp, "measure_operating_point", new { project = "Test" })).GetProperty("status").GetString());

        var chosen = await EditAsync(mcp, 2, new { type = "set_footprint", references = new[] { "R1" }, footprint = "0805" });
        Assert.Empty(chosen.GetProperty("boardProblems").EnumerateArray());
    }

    [Fact]
    public async Task Every_tool_and_parameter_is_described_where_it_is_used()
    {
        await using var api = new ApiFactory(postgres);
        await using var mcp = await api.ConnectAssistantAsync();

        var tools = await mcp.ListToolsAsync(cancellationToken: Token);

        Assert.Contains(tools, tool => tool.Name == "edit_design");
        // The list goes along with every question to the model: what it costs, it costs every time.
        Assert.InRange(tools.Sum(tool => tool.JsonSchema.GetRawText().Length + tool.Description.Length), 0, 75_000);
        Assert.All(tools, tool =>
        {
            Assert.False(string.IsNullOrEmpty(tool.Description), tool.Name);
            Assert.DoesNotContain("$ref", tool.JsonSchema.GetRawText(), StringComparison.Ordinal);
            Assert.All(
                tool.JsonSchema.GetProperty("properties").EnumerateObject(),
                parameter => Assert.True(parameter.Value.TryGetProperty("description", out _), $"{tool.Name}.{parameter.Name}"));
        });
    }

    private static Task<JsonElement> EditAsync(McpClient mcp, int version, params object[] edits) =>
        CallAsync(mcp, "edit_design", new { project = "Test", version, summary = "Edit", edits });

    private static async Task<JsonElement> CallAsync(McpClient mcp, string tool, object arguments)
    {
        var answer = await TryAsync(mcp, tool, arguments);
        Assert.False(answer.IsError ?? false, TextOf(answer));
        return JsonDocument.Parse(TextOf(answer)).RootElement;
    }

    private static async Task<SKBitmap> ScreenshotAsync(McpClient mcp, object arguments)
    {
        var answer = Assert.Single((await TryAsync(mcp, "screenshot", arguments)).Content);
        Assert.False(answer is TextContentBlock, (answer as TextContentBlock)?.Text);
        var image = Assert.IsType<ImageContentBlock>(answer);
        Assert.Equal("image/png", image.MimeType);
        return SKBitmap.Decode(image.DecodedData.Span);
    }

    private static async Task<(SKBitmap Image, string Caption)> PlotAsync(McpClient mcp, object arguments)
    {
        var answer = await TryAsync(mcp, "plot", arguments);
        Assert.False(answer.IsError ?? false, (answer.Content[0] as TextContentBlock)?.Text);
        var image = Assert.IsType<ImageContentBlock>(answer.Content[0]);
        return (SKBitmap.Decode(image.DecodedData.Span), Assert.IsType<TextContentBlock>(answer.Content[1]).Text);
    }

    private static async Task<CallToolResult> TryAsync(McpClient mcp, string tool, object arguments) =>
        await mcp.CallToolAsync(
            tool,
            JsonSerializer.SerializeToElement(arguments).EnumerateObject()
                .ToDictionary(argument => argument.Name, argument => (object?)argument.Value),
            cancellationToken: Token);

    private static string TextOf(CallToolResult answer) => Assert.IsType<TextContentBlock>(Assert.Single(answer.Content)).Text;

    private static bool HasRed(SKBitmap image) =>
        image.Pixels.Any(pixel => pixel is { Red: > 200, Green: < 60, Blue: < 60 });
}
