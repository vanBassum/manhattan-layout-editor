using System.Numerics;
using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Application.Simulation;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>One frequency of a result in the whole circuit: it has to be the same point as in the graph.</summary>
public sealed class AcPointTests(NgspiceFixture ngspice)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<AcAnalysis> AnalysisOfAsync(Design design)
    {
        var settings = (await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        return new(
            new OneDesign(design),
            new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance),
            TimeProvider.System);
    }

    private async Task<AcResult> MeasureAsync(Design design)
    {
        var analysis = await AnalysisOfAsync(design);
        return (await analysis.MeasureAsync(await analysis.PrepareAsync(Guid.Empty, null, [], Token), null, Token).LastAsync(Token)).Result!;
    }

    private async Task<DrawnAcPoint> LookAsync(Design design, AcPoint at) =>
        await (await AnalysisOfAsync(design)).MeasureAndDrawAsync(Guid.Empty, null, [], at, Token);

    /// <summary>By the same calculation as the bandwidth in <see cref="AcAnalysisTests"/>.</summary>
    [Theory]
    [InlineData(1e3, 0.05255001, 179.9960, 0.05328627, -179.9865)]
    [InlineData(1e6, 0.05236345, 179.2611, 0.05351467, 177.9600)]
    [InlineData(1e8, 0.04556879, 58.61303, 0.03165127, 60.79153)]
    public async Task The_current_through_output_transistors_that_conduct_is_that_of_an_independent_calculation(
        double hertz, double upper, double upperPhase, double lower, double lowerPhase)
    {
        var design = Circuits.CandidateP.SetAc(new(new(1, 1e9, 10), new(ExcitationKind.Voltage, "VIN")));
        var result = await MeasureAsync(design);

        var point = await LookAsync(design, new(result.Frequencies.MinBy(at => Math.Abs(Math.Log(at / hertz))), null, result.Inputs));

        var readings = point.Things.SelectMany(thing => thing.Readings).ToDictionary(reading => reading.Name);
        foreach (var (name, amps, phase) in new[] { ("Ic(Q2)", upper, upperPhase), ("Ic(Q5)", lower, lowerPhase) })
        {
            Assert.Equal(amps, readings[name].Value!.Value, 1e-7);
            Assert.Equal(phase, readings[name].Phase!.Value, 1e-3);
        }
    }

    public static TheoryData<SweepAxis> Traces => new(
        new SweepAxis(new(SweepKind.Capacitance, "C1"), 0.000001m, 0.000003m, 0.000002m),
        new SweepAxis(new(SweepKind.Temperature), 10, 45, 35),
        new SweepAxis(new(SweepKind.Trimmer, "RV1"), 40, 43.3m, 3.3m));

    [Theory]
    [MemberData(nameof(Traces))]
    public async Task A_point_is_exactly_what_every_curve_has_there(SweepAxis traces)
    {
        const int maxChannels = 8;
        var design = Circuits.OutputStage.SetAc(new(new(1, 1e8, 10), new(ExcitationKind.Voltage, "VIN", Amplitude: 0.5, Phase: 20), traces));
        var names = AcReadings.AvailableIn(new(design)).Select(reading => reading.Name).ToList();
        var results = new List<AcResult>();
        foreach (var some in names.Chunk(maxChannels))
        {
            results.Add(await MeasureAsync(design.SetAcChannels([.. some.Select(name => new AcChannel(name, null, AcQuantity.Magnitude))])));
        }

        var curves = results.SelectMany(result => result.Responses).ToDictionary(response => response.Reading);
        Assert.Equal(names.Count, curves.Count);
        foreach (var (trace, value) in traces.Values.Index())
        {
            foreach (var k in new[] { 0, 37, 80 })
            {
                var point = await LookAsync(design, new(results[0].Frequencies[k], value, results[0].Inputs));

                var readings = point.Things.SelectMany(thing => thing.Readings).ToList();
                Assert.Equal(names.Order(), readings.Select(reading => reading.Name).Order());
                Assert.All(readings, reading =>
                {
                    var curve = curves[reading.Name].Traces[trace];
                    Assert.Equal(curve.Magnitude![k] ?? 0, reading.Value);
                    Assert.Equal(curve.Phase![k], reading.Phase);
                });
                Assert.All(point.Shapes, shape =>
                {
                    var curve = curves[shape.Name].Traces[trace];
                    Assert.Equal(curve.Magnitude![k], shape.Amplitude[shape.Point]);
                    Assert.Equal(curve.UnwrappedPhase![k], shape.Phase[shape.Point]);
                    Assert.Equal(curve.Magnitude.Max(), shape.Amplitude.Max());
                    Assert.Equal(curve.Magnitude.Min(), shape.Amplitude.Min());
                });
            }
        }
    }

    /// <summary>R1 from IN, and from there R2 and C1 beside each other to ground. All three meet at (6, 10).</summary>
    private static readonly Design Branched = Design.Empty
        .AddPart(new("R1", "resistor") { Value = "1k", Position = new(0, 0) })
        .AddPart(new("R2", "resistor") { Value = "2k", Position = new(0, 10) })
        .AddPart(new("C1", "capacitor") { Value = "159nF", Position = new(0, 20) })
        .SetWires([
            .. Wire.Along([End("R1", 2), new(6, 0), new(6, 10)]),
            .. Wire.Along([End("R2", 2), new(6, 10)]),
            .. Wire.Along([End("C1", 2), new(6, 20), new(6, 10)]),
        ])
        .SetLabels([new(End("R1", 1), "IN"), new(End("R2", 1), "GND"), new(End("C1", 1), "GND"), new(new(6, 20), "OUT")])
        .SetSource("IN", 3)
        .SetAc(new(new(10, 1e5, 10), new(ExcitationKind.Voltage, "IN", Amplitude: 2, Phase: 30)));

    private static GridPoint End(string part, int pin)
    {
        var y = part switch { "R1" => 0, "R2" => 10, _ => 20 };
        var design = Design.Empty.AddPart(new(part, part == "C1" ? "capacitor" : "resistor") { Position = new(0, y) });
        return design.Parts[part].PinEnds.Single(end => end.Pin.Number == $"{pin}").End;
    }

    [Theory]
    [InlineData(0)]
    [InlineData(20)]
    [InlineData(40)]
    public async Task Currents_divide_with_their_phase_as_the_formula_says(int k)
    {
        var result = await MeasureAsync(Branched);

        var point = await LookAsync(Branched, new(result.Frequencies[k], null, result.Inputs));

        var admittance = new Complex(0, 2 * Math.PI * result.Frequencies[k] * 159e-9);
        var source = Complex.FromPolarCoordinates(2, Math.PI / 6);
        var output = source / (1 + (1e3 * ((1 / 2e3) + admittance)));
        var expected = new Dictionary<string, Complex> { ["R1"] = (output - source) / 1e3, ["R2"] = output / 2e3, ["C1"] = output * admittance };
        Assert.Equal(3, point.Stretches.Count);
        Assert.All(point.Stretches, stretch =>
        {
            Near(output, stretch.Volts!.Value, stretch.VoltsPhase!.Value);
            Near(expected[stretch.CurrentInto!], stretch.Amps!.Value, stretch.AmpsPhase!.Value);
            Assert.Equal($"I({stretch.CurrentInto})", stretch.CurrentReading);
        });

        // With their phases they leave nothing, and without those they do not add up.
        var largest = point.Stretches.Max(stretch => stretch.Amps!.Value);
        var sum = point.Stretches.Aggregate(Complex.Zero, (sum, stretch) => sum + Polar(stretch.Amps!.Value, stretch.AmpsPhase!.Value));
        Assert.InRange(sum.Magnitude, 0, 1e-6 * largest);
        if (k == 20)
        {
            Assert.True(point.Stretches.Sum(stretch => stretch.Amps!.Value) - (2 * largest) > 0.1 * largest);
        }

        // In a part it counts from its first pin to its second, so the other way around for what comes in at the second.
        var readings = point.Things.SelectMany(thing => thing.Readings).ToDictionary(reading => reading.Name);
        Assert.All(expected, part => Near(-part.Value, readings[$"I({part.Key})"].Value!.Value, readings[$"I({part.Key})"].Phase!.Value));
        Assert.Equal(90, Math.IEEERemainder(readings["I(C1)"].Phase!.Value - readings["I(R2)"].Phase!.Value, 360), 1e-4);
    }

    private static Complex Polar(double size, double degrees) => Complex.FromPolarCoordinates(size, degrees * Math.PI / 180);

    private static void Near(Complex expected, double size, double degrees) =>
        Assert.InRange((Polar(size, degrees) - expected).Magnitude, 0, 1e-6 * expected.Magnitude);

    [Fact]
    public async Task The_schematic_has_the_amplitudes_and_no_arrows()
    {
        var result = await MeasureAsync(Branched);

        var items = (await LookAsync(Branched, new(result.Frequencies[0], null, result.Inputs))).Drawing.Items;

        Assert.DoesNotContain(items, item => item is DrawnPath { Layer: Layer.Currents });
        var texts = items.OfType<DrawnText>().ToList();
        Assert.Equal(["1.333 V", "2 V"], texts.Where(text => text.Layer == Layer.Voltages).Select(text => text.Text).Order());
        Assert.Contains(texts, text => text is { Layer: Layer.Currents, Text: "667 µA" });
        Assert.DoesNotContain(texts, text => text.Layer == Layer.Powers);
    }

    [Fact]
    public async Task A_net_without_a_signal_has_no_amplitude_and_no_phase()
    {
        var design = Circuits.OutputStage.SetAc(new(new(10, 1e4, 5), new(ExcitationKind.Voltage, "VIN")));
        var result = await MeasureAsync(design);

        var point = await LookAsync(design, new(result.Frequencies[3], null, result.Inputs));

        var supply = Assert.Single(point.Things, thing => thing is { Group: ReadingGroup.Nets, Name: "V+" }).Readings[0];
        Assert.Equal((0, null), (supply.Value, supply.Phase));
    }

    [Fact]
    public async Task A_sharp_resonance_is_not_left_out_of_a_shape()
    {
        var design = Circuits.Of("R1 resistor 1 IN A", "L1 inductor 1mH A OUT", "C1 capacitor 100nF OUT GND").SetSource("IN", 0)
            .SetAc(new(new(1, 1e8, 200), new(ExcitationKind.Voltage, "IN")))
            .SetAcChannels([new("OUT", null, AcQuantity.Magnitude)]);
        var result = await MeasureAsync(design);

        var shape = Assert.Single((await LookAsync(design, new(result.Frequencies[0], null, result.Inputs))).Shapes, shape => shape.Name == "OUT");

        Assert.Equal(result.Responses[0].Traces[0].Magnitude!.Max(), shape.Amplitude.Max());
        Assert.True(shape.Amplitude.Max() > 50);
        Assert.InRange(shape.Hertz.Count, 41, 44);
    }

    [Fact]
    public async Task Refuses_a_point_that_is_not_of_this_result()
    {
        var design = Circuits.OutputStage.SetAc(new(
            new(10, 1e4, 5), new(ExcitationKind.Voltage, "VIN"), new(new(SweepKind.Temperature), 20, 30, 10)));
        var result = await MeasureAsync(design);
        var right = new AcPoint(result.Frequencies[2], 20, result.Inputs);

        async Task Refused(string because, Design design, AcPoint at) =>
            Assert.Contains(because, (await Assert.ThrowsAsync<DomainException>(() => LookAsync(design, at))).Message, StringComparison.Ordinal);

        await Refused("changed since", design.SetValue("R1", "10k"), right);
        await Refused("no such frequency", design, right with { Hertz = result.Frequencies[2] * 1.0001 });
        await Refused("no such trace", design, right with { Trace = 25 });
        await Refused("no such trace", design, right with { Trace = null });
    }
}
