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

    private async Task<Solution> SolveAsync(Design design)
    {
        var circuit = new Circuit(design);
        Assert.Empty(circuit.Gaps);
        var solution = Assert.Single(await AnswerAsync([circuit])).Solution!;
        Assert.True(CurrentBalance.WorstOf(circuit, solution).IsRight);
        return solution;
    }

    private async Task<IReadOnlyList<Answer>> AnswerAsync(IReadOnlyList<Circuit> circuits, string program = "ngspice")
    {
        var settings = (await ngspice.SettingsAsync(program)).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        var engine = new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
        return await engine.SolveAsync(circuits, Tolerances.AtRest, Token);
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
    public async Task An_inductor_is_a_short_circuit_for_a_direct_current()
    {
        var solution = await SolveAsync(
            Circuits.Of("R1 resistor 1k IN A", "L1 inductor 10mH A B", "R2 resistor 2k B GND").SetSource("IN", 3));

        Assert.Equal(solution.Volts["A"], solution.Volts["B"], Nanovolt);
        Assert.Equal(0.001, solution.InductorAmps["L1"], 1e-11);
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
    public async Task A_supply_on_the_bench_needs_no_ground()
    {
        var solution = await SolveAsync(
            Circuits.Of("R1 resistor 1k A B").SetSupply(new("V1", SupplyKind.Voltage, 10, "A", "B")));

        Assert.Equal((10, 0), (solution.Volts["A"], solution.Volts["B"]));
        Assert.Equal(0.01, solution.SupplyAmps["V1"], 1e-12);
    }

    [Fact]
    public async Task A_meter_reads_the_voltage_between_its_terminals()
    {
        var design = Circuits.Of("R1 resistor 1k A B", "R2 resistor 3k B C")
            .SetSupply(new("V1", SupplyKind.Voltage, 8, "A", "C")).SetMeter(new("M1", "B", "C"));
        var circuit = new Circuit(design);

        var readings = OperatingPointReadings.Of(circuit, await SolveAsync(design));

        Assert.Equal(new MeterReading("M1", 6), Assert.Single(readings.Meters));
    }

    [Fact]
    public async Task A_transistor_between_a_voltage_and_a_current_supply()
    {
        // 10 µA from E to B, and 5 V on C over E: what a curve tracer does.
        var solution = await SolveAsync(
            Circuits.Of("Q1 npn-cbe X C B E").WithModel("X", ".model X NPN(IS=1e-14 BF=100 TNOM=25)")
                .SetSupply(new("V1", SupplyKind.Voltage, 5, "C", "E"))
                .SetSupply(new("I1", SupplyKind.Current, 10e-6, "B", "E")));

        Assert.Equal(10e-6, solution.TransistorAmps["Q1"].Base, 1e-12);
        Assert.Equal(1e-3, solution.TransistorAmps["Q1"].Collector, 1e-9);
        Assert.Equal(1e-3, solution.SupplyAmps["V1"], 1e-9);
        Assert.InRange(solution.Volts["B"] - solution.Volts["E"], 0.5, 0.8);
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

    /// <summary>An element that is left out on the way to the simulator would give a valid measurement of another circuit.</summary>
    [Fact]
    public async Task Every_kind_of_element_gets_to_the_simulator()
    {
        var design = Circuits.Of(
            "R1 resistor 1k V C", "C1 capacitor 1uF C GND", "I1 current-source 1mA GND D", "D1 diode X D GND", "Q1 npn-cbe Y C B GND", "R2 resistor 100k V B",
            "L1 inductor 1mH C E", "R3 resistor 10k E GND")
            .SetSource("V", 5).WithModel("X", ".model X D(IS=1e-14 N=1)").WithModel("Y", ".model Y NPN(IS=1e-14 BF=100)");
        var kinds = typeof(CircuitElement).Assembly.GetTypes().Where(type => type.IsSubclassOf(typeof(CircuitElement)));

        Assert.Equal(kinds.ToHashSet(), new Circuit(design).Elements.Select(element => element.GetType()).ToHashSet());
        await SolveAsync(design);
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
    public async Task No_answer_is_not_taken_for_an_answer()
    {
        var circuit = new Circuit(Circuits.Of("R1 resistor 1k A GND").SetSource("A", 1));

        var answers = await AnswerAsync([circuit, circuit], program: "true");

        Assert.Equal(2, answers.Count);
        Assert.All(answers, answer => Assert.Equal((null, "The simulator found no operating point for this circuit."), (answer.Solution, answer.Problem)));
    }

    [Fact]
    public async Task Circuits_that_are_solved_together_have_the_answers_they_have_alone()
    {
        var design = Circuits.OutputStage;
        var circuits = new[]
        {
            design, design.SetTrimmer("RV1", 30).SetTemperature(75), design.SetValue("R6", "1k"), design.SetSource("V+", 9).SetSource("V-", -9), design,
        }.Select(changed => new Circuit(changed)).ToList();

        var together = await AnswerAsync(circuits);

        foreach (var (circuit, answer) in circuits.Zip(together))
        {
            var alone = Assert.Single(await AnswerAsync([circuit])).Solution!;
            Assert.Equal(alone.Volts, answer.Solution!.Volts);
            Assert.Equal(alone.TransistorAmps, answer.Solution.TransistorAmps);
            Assert.Equal(alone.SourceAmps, answer.Solution.SourceAmps);
        }
    }

    [Fact]
    public async Task Circuits_that_are_connected_otherwise_are_not_solved_together()
    {
        var circuits = new[] { "R1 resistor 1k A GND", "R1 resistor 1k GND A" }.Select(part => new Circuit(Circuits.Of(part).SetSource("A", 1)));

        await Assert.ThrowsAsync<ArgumentException>(() => AnswerAsync([.. circuits]));
    }

    [Fact]
    public void An_answer_in_which_the_currents_do_not_add_up_is_wrong()
    {
        var circuit = new Circuit(Circuits.Of("R1 resistor 3k IN A", "R2 resistor 1k A GND").SetSource("IN", 12));
        Solution Answer(double volts) => new("test", new Dictionary<string, double> { ["IN"] = 12, ["A"] = volts, ["GND"] = 0 },
            new Dictionary<string, double> { ["IN"] = (12 - volts) / 3000 }, new Dictionary<string, double>(), new Dictionary<string, double>(),
            new Dictionary<string, TransistorAmps>(),
            new Dictionary<string, double>());

        Assert.True(CurrentBalance.WorstOf(circuit, Answer(3)).IsRight);
        var wrong = CurrentBalance.WorstOf(circuit, Answer(3.01));
        Assert.Equal(("A", false), (wrong.Net, wrong.IsRight));
    }
}
