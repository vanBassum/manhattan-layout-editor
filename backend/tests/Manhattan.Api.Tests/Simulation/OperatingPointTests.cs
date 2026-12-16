using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>The operating point of circuits of which the answer is known, with the real simulator.</summary>
public sealed class OperatingPointTests(NgspiceFixture ngspice)
{
    private const double Nanovolt = 1e-9;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<Solution> SolveAsync(Design design, string program = "ngspice")
    {
        var circuit = new Circuit(design);
        Assert.Empty(circuit.Gaps);
        var settings = (await ngspice.SettingsAsync(program)).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        var engine = new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
        var solution = await engine.SolveAsync(circuit, OperatingPoint.Tolerances, Token);
        Assert.True(CurrentBalance.WorstOf(circuit, solution).IsRight);
        return solution;
    }

    [Fact]
    public async Task A_divider_and_a_trimmer_divide_by_their_resistance()
    {
        var solution = await SolveAsync(
            Circuits.Of("R1 resistor 3k IN A", "R2 resistor 1k A GND", "RV1 trimmer 10k IN W GND", "C1 capacitor 100nF A GND")
                .SetSource("IN", 12).SetTrimmer("RV1", 25));

        Assert.Equal(3, solution.Volts["A"], Nanovolt);
        Assert.Equal(9, solution.Volts["W"], Nanovolt);
        Assert.Equal(0.003 + 0.0012, solution.SourceAmps["IN"], 1e-11);
        Assert.StartsWith("ngspice-", solution.Simulator, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_diode_follows_the_law_of_Shockley()
    {
        var solution = await SolveAsync(
            Circuits.Of("I1 current-source 1mA GND A", "D1 diode X GND A").SetTemperature(25).WithModel("X", ".model X D(IS=1e-14 N=1 TNOM=25)"));

        // kT/q at 25 °C is 25.69258 mV.
        Assert.Equal(25.692579e-3 * Math.Log((1e-3 / 1e-14) + 1), solution.Volts["A"], 1e-6);
        Assert.Equal(1e-3, solution.DiodeAmps["D1"], 1e-9);
    }

    [Fact]
    public async Task A_transistor_with_a_resistor_at_its_emitter()
    {
        var solution = await SolveAsync(
            Circuits.Of("Q1 npn-cbe X C B E", "R1 resistor 1k VCC C", "R2 resistor 1k E GND")
                .SetSource("VCC", 10).SetSource("B", 2).WithModel("X", ".model X NPN(IS=1e-14 BF=100 TNOM=25)"));

        // Ve = 1k · Ic · (1 + 1/BF), with Ic = IS · exp((2 - Ve) / Vt).
        Assert.Equal(1.341946, solution.Volts["E"], 2e-6);
        Assert.Equal(1.32866e-3, solution.TransistorAmps["Q1"].Collector, 1e-8);
        Assert.Equal(1.32866e-5, solution.TransistorAmps["Q1"].Base, 1e-10);
    }

    [Fact]
    public async Task A_current_source_drives_its_current_out_of_its_second_pin()
    {
        var solution = await SolveAsync(Circuits.Of("I1 current-source 2mA GND A", "R1 resistor 1k A GND"));

        Assert.Equal(2, solution.Volts["A"], Nanovolt);
    }

    [Fact]
    public async Task An_output_stage_rests_where_it_did_in_the_old_editor()
    {
        var solution = await SolveAsync(Circuits.OutputStage);

        var expected = new Dictionary<string, double>
        {
            ["B1"] = 1.0082281087712297,
            ["B2"] = -1.1435720384459664,
            ["BB"] = -0.513961648831831,
            ["VOUT"] = -0.06270306050666051,
            ["Q1C"] = 11.258758507586913,
            ["Q1E"] = 0.29774675427411323,
            ["Q2B"] = 11.38901417414323,
            ["O1"] = -0.05509001508569994,
            ["O2"] = -0.07423504720928739,
            ["Q4C"] = -11.218781865145004,
            ["Q4E"] = -0.4474051517351451,
            ["Q5B"] = -11.356681183074599,
        };
        Assert.All(expected, net => Assert.Equal(net.Value, solution.Volts[net.Key], Nanovolt));
        Assert.Equal(0.00924285842422, solution.TransistorAmps["Q5"].Collector, 1e-11);
    }

    [Fact]
    public async Task No_answer_is_not_taken_for_an_answer() =>
        await Assert.ThrowsAsync<NoSolutionException>(
            () => SolveAsync(Circuits.Of("R1 resistor 1k A GND").SetSource("A", 1), program: "true"));

    [Fact]
    public void An_answer_in_which_the_currents_do_not_add_up_is_wrong()
    {
        var circuit = new Circuit(Circuits.Of("R1 resistor 3k IN A", "R2 resistor 1k A GND").SetSource("IN", 12));
        Solution Answer(double volts) => new("test", new Dictionary<string, double> { ["IN"] = 12, ["A"] = volts, ["GND"] = 0 },
            new Dictionary<string, double> { ["IN"] = (12 - volts) / 3000 }, new Dictionary<string, double>(), new Dictionary<string, TransistorAmps>());

        Assert.True(CurrentBalance.WorstOf(circuit, Answer(3)).IsRight);
        var wrong = CurrentBalance.WorstOf(circuit, Answer(3.01));
        Assert.Equal(("A", false), (wrong.Net, wrong.IsRight));
    }
}
