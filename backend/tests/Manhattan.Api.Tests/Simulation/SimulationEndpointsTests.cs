using System.Net;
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

    private static object Source(string net, double? volts) => new { type = "set_source", net, volts };

    private async Task<(ApiFactory Api, ProjectClient Project)> StartAsync(params object[] edits)
    {
        var api = new ApiFactory(postgres, settings: await ngspice.SettingsAsync());
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());
        await project.EditAsync(1, edits);
        return (api, project);
    }

    private static Task<JsonElement> MeasureAsync(ProjectClient project, params object[] temporary) =>
        project.SendAsync("/measurements/operating-point", new { version = (int?)null, temporary });

    /// <summary>The voltages, as "IN=12 OUT=3".</summary>
    private static string Nets(JsonElement measurement) => string.Join(
        ' ',
        measurement.GetProperty("readings").GetProperty("nets").EnumerateArray()
            .Select(net => $"{net.GetProperty("net")}={net.GetProperty("volts")}"));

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
            """[{"net":"IN","volts":12,"amps":0.003,"watts":0.036}]""", measurement.GetProperty("readings").GetProperty("sources").GetRawText());
        Assert.Contains(answer.GetProperty("drawing").GetProperty("items").EnumerateArray(), item =>
            item.GetProperty("layer").GetString() == "voltages" && item.GetProperty("net").GetString() == "OUT"
            && item.GetProperty("text").GetString() == "3 V");
    }

    [Fact]
    public async Task A_temporary_change_is_measured_and_not_saved()
    {
        var (api, project) = await StartAsync(Divider);
        await using var _ = api;

        var answer = await MeasureAsync(project, Source("IN", 6), new { type = "set_value", reference = "R2", value = "3k" });
        var tried = answer.GetProperty("measurement");

        Assert.Equal("IN=6 OUT=3", Nets(tried));
        Assert.Equal("""[{"net":"IN","volts":6}]""", answer.GetProperty("bench").GetProperty("sources").GetRawText());
        Assert.Equal("""{"type":"set_source","net":"IN","volts":6}""", tried.GetProperty("temporary")[0].GetRawText());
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
            ["model BC546", "source VIN"],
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
            2, new { type = "set_trimmer", reference = "RV1", percent = 80 }, new { type = "set_temperature", celsius = 40 }, Source("IN", null));

        var bench = (await MeasureAsync(project)).GetProperty("bench");
        Assert.Equal("""[{"reference":"RV1","value":"10k","percent":80}]""", bench.GetProperty("trimmers").GetRawText());
        Assert.Equal(40, bench.GetProperty("temperature").GetDouble());
        Assert.Empty(bench.GetProperty("sources").EnumerateArray());
        Assert.Equal("""["IN","OUT"]""", bench.GetProperty("freeNets").GetRawText());

        await project.ChangeAsync("/undo", 3);
        bench = (await MeasureAsync(project)).GetProperty("bench");
        Assert.Equal("""[{"net":"IN","volts":12}]""", bench.GetProperty("sources").GetRawText());
        Assert.Equal("""[{"reference":"RV1","value":"10k","percent":null}]""", bench.GetProperty("trimmers").GetRawText());
        Assert.Equal(25, bench.GetProperty("temperature").GetDouble());
    }

    [Fact]
    public async Task A_temporary_change_that_is_not_possible_is_refused()
    {
        var (api, project) = await StartAsync(Divider);
        await using var _ = api;

        var response = await project.PostAsync(
            "/measurements/operating-point", new { version = 2, temporary = new[] { Source("V+", 5) } });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("no net with the label \"V+\"", await ProjectClient.ProblemAsync(response), StringComparison.Ordinal);

        // Nothing that changes the drawing.
        response = await project.PostAsync(
            "/measurements/operating-point", new { version = 2, temporary = new[] { Part("R3", "resistor", "1k", "IN", "GND") } });
        Assert.Equal(
            "At $.temporary[0]: There is no type \"add_part\" here. "
            + "The types of edits are set_value, set_source, set_trimmer, set_temperature, set_model.",
            await ProjectClient.ProblemAsync(response));
    }
}
