using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>Spectra of circuits of which they are known, from the setup up to and including the real simulator.</summary>
public sealed class SpectrumReferenceTests(NgspiceFixture ngspice)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<TransientAnalysis> AnalysisOfAsync(Design design)
    {
        var settings = (await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        var simulator = new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
        return new(new OneDesign(design), simulator, TimeProvider.System);
    }

    private async Task<TraceSpectrum> TraceOfAsync(Design design, TransientSetup setup, string reading)
    {
        var analysis = await AnalysisOfAsync(design.SetTransient(setup).SetTransientChannels([new(reading)]));
        var prepared = await analysis.PrepareAsync(Guid.Empty, null, [], null, true, Token);
        return Assert.Single((await analysis.MeasureAsync(prepared, Token).LastAsync(Token)).Result!.Spectrum!.Traces);
    }

    private async Task<CurveSpectrum> SpectrumOfAsync(Design design, Waveform waveform, string reading, double? stop = 30e-3, double? maxStep = null, string net = "IN")
    {
        var trace = await TraceOfAsync(design, new([new(ExcitationKind.Voltage, net, waveform)], Stop: stop, MaxStep: maxStep), reading);
        Assert.True(trace.Problem is null, trace.Problem?.Message);
        return Assert.Single(trace.Curves)!;
    }

    private static double Decibels(double part) => 20 * Math.Log10(Math.Max(Math.Abs(part), 1e-300));

    private static Design Resistor => Circuits.Of("R1 resistor 1k IN GND").SetSource("IN", 0);

    [Fact]
    public async Task A_sine_has_no_harmonics_and_its_direct_voltage_is_apart()
    {
        var spectrum = await SpectrumOfAsync(Resistor, new SineWave(2.5, 1, 1000), "IN");

        Assert.Equal(2.5, spectrum.Direct, 1e-6);
        Assert.Equal((1000, true), (spectrum.Reference!.Hertz, spectrum.Reference.IsSignal));
        Assert.Equal(Math.Sqrt(0.5), spectrum.Reference.Rms, 1e-4);
        Assert.Equal(200, spectrum.Values.Count);
        Assert.Equal(9, spectrum.Harmonics.Count);
        Assert.All(spectrum.Harmonics, harmonic => Assert.True(harmonic.Decibels < -110, $"{harmonic}"));
        Assert.True(spectrum.IsSettled);
        Assert.Empty(spectrum.Warnings);
    }

    [Theory]
    [InlineData(5e-9, null)]
    [InlineData(20e-9, 1e-6)]
    [InlineData(50e-9, 1e-6)]
    public async Task A_square_has_the_harmonics_of_its_formula_however_short_its_edges_are(double edge, double? maxStep)
    {
        var spectrum = await SpectrumOfAsync(Resistor, new SquareWave(-1, 1, 1000, Rise: edge, Fall: edge), "IN", maxStep: maxStep);

        AssertIs(spectrum, number => number % 2 == 0 ? 0 : 4 / (Math.PI * number) * Sinc(number * edge * 1000), allowed: -140);

        static double Sinc(double x) => Math.Sin(Math.PI * x) / (Math.PI * x);
    }

    [Fact]
    public async Task A_triangle_has_the_harmonics_of_its_formula()
    {
        var spectrum = await SpectrumOfAsync(Resistor, new TriangleWave(-1, 1, 1000, Symmetry: 50), "IN");

        AssertIs(spectrum, number => number % 2 == 0 ? 0 : 8 / Math.Pow(Math.PI * number, 2), allowed: -130);
    }

    /// <param name="amplitude">Of every harmonic, the fundamental included.</param>
    /// <param name="allowed">In dBc.</param>
    private static void AssertIs(CurveSpectrum spectrum, Func<int, double> amplitude, double allowed)
    {
        var fundamental = amplitude(1) / Math.Sqrt(2);
        for (var number = 1; number <= 10; number++)
        {
            var error = Decibels((spectrum.Values[(number * 20) - 1] / fundamental) - (amplitude(number) / amplitude(1)));
            Assert.True(error < allowed, $"H{number} is {error} dBc off.");
        }
    }

    [Fact]
    public async Task Two_tones_stay_two_tones()
    {
        var design = Circuits.Of("R1 resistor 1k A OUT", "R2 resistor 1k B OUT", "R3 resistor 1k OUT GND").SetSource("A", 0).SetSource("B", 0);
        var trace = await TraceOfAsync(
            design,
            new([new(ExcitationKind.Voltage, "A", new SineWave(0, 3, 19e3)), new(ExcitationKind.Voltage, "B", new SineWave(0, 1.5, 20e3))], Stop: 30e-3),
            "OUT");

        var spectrum = Assert.Single(trace.Curves)!;
        Assert.Equal([19e3, 20e3], trace.Stretch!.Tones.Select(tone => Math.Round(tone, 6)));
        Assert.Equal(20, trace.Stretch.Periods);
        Assert.Equal([19e3, 20e3], spectrum.Peaks.Take(2).Select(peak => peak.Hertz));
        Assert.Equal(-6.021, spectrum.Peaks[1].Decibels, 0.02);
        Assert.Null(spectrum.Distortion);
        Assert.Empty(spectrum.Harmonics);
        Assert.Null(spectrum.IsSettled);
    }

    [Fact]
    public async Task A_filter_gives_the_same_gain_as_over_the_frequency()
    {
        // The corner of 1 kΩ and 159.155 nF is at 1 kHz: 1/√2 of the signal is left.
        var design = Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 159.155nF OUT GND").SetSource("IN", 0);

        var spectrum = await SpectrumOfAsync(design, new SineWave(0, 1, 1000), "OUT");

        Assert.Equal(-3.0103, Decibels(spectrum.Reference!.Rms * Math.Sqrt(2)), 0.003);
    }

    [Fact]
    public async Task A_transistor_has_the_harmonics_of_an_exponent()
    {
        const double amplitude = 0.04, thermal = 1.38064852e-23 * 298.15 / 1.6021766208e-19;
        var design = Circuits.Of("Q1 npn-cbe IDEAL C B GND").SetSource("B", 0.6).SetSource("C", 5).SetEnvironment(new(25))
            .WithModel("IDEAL", ".model IDEAL NPN(IS=1e-15 BF=100)");

        var spectrum = await SpectrumOfAsync(design, new SineWave(0.6, amplitude, 1000), "Ic(Q1)", net: "B", maxStep: 1e-6);

        Assert.All(spectrum.Harmonics.Where(harmonic => harmonic.Number <= 6), harmonic =>
            Assert.Equal(Decibels(Bessel(harmonic.Number) / Bessel(1)), harmonic.Decibels, 0.01));

        static double Bessel(int order)
        {
            var (half, term, sum) = (amplitude / thermal / 2, 1.0, 0.0);
            for (var k = 1; k <= order; k++)
            {
                term *= half / k;
            }

            for (var k = 1; k < 30; k++)
            {
                sum += term;
                term *= half * half / (k * (k + order));
            }

            return sum;
        }
    }

    [Fact]
    public async Task The_distortion_of_candidate_P_is_what_it_was_found_to_be()
    {
        var spectrum = await SpectrumOfAsync(Circuits.CandidateP, new SineWave(0, 4, 1000), "VOUT", net: "VIN");

        Assert.Equal(0.0251, spectrum.Distortion!.Percent, 0.0001);
        Assert.False(spectrum.Distortion.IsBelowLimit);
        Assert.InRange(Decibels(spectrum.Limit!.Value / spectrum.Reference!.Rms), -130, -115);
        Assert.True(spectrum.IsSettled);
        Assert.Empty(spectrum.Warnings);

        // With a fifth of the step the harmonics are known about 25 times better, which is what the limit is held against.
        var better = await SpectrumOfAsync(Circuits.CandidateP, new SineWave(0, 4, 1000), "VOUT", net: "VIN", maxStep: 1e-6);
        var error = spectrum.Values.Zip(better.Values).Index().Where(value => value.Index is > 22).Max(value => Math.Abs(value.Item.First - value.Item.Second));
        Assert.True(error < 2 * spectrum.Limit.Value, $"The error is {error}, and the limit says {spectrum.Limit}.");
    }

    [Fact]
    public async Task An_amplifier_that_clips_is_still_settling()
    {
        var spectrum = await SpectrumOfAsync(Circuits.CandidateP, new SineWave(0, 12, 1000), "VOUT", net: "VIN");

        Assert.Equal(5.65, spectrum.Distortion!.Percent, 0.1);
        Assert.False(spectrum.IsSettled);
        Assert.StartsWith("Not settled: THD still goes from 5.", Assert.Single(spectrum.Warnings), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Too_short_a_measurement_says_which_stop_is_long_enough()
    {
        var sine = new SineWave(0, 1, 1000);
        TransientSetup For(double? stop) => new([new(ExcitationKind.Voltage, "IN", sine)], Stop: stop);

        var tooShort = await TraceOfAsync(Resistor, For(null), "IN");

        Assert.Empty(tooShort.Curves);
        Assert.Equal("A spectrum needs at least 4 periods: there are 3 from 0 s to 3 ms.", tooShort.Problem!.Message);
        Assert.Equal(30e-3, tooShort.Problem.Stop);
        Assert.Equal(20, (await TraceOfAsync(Resistor, For(tooShort.Problem.Stop), "IN")).Stretch!.Periods);
    }

    [Fact]
    public async Task A_step_too_large_for_the_distortion_says_which_is_small_enough()
    {
        TransientSetup For(double step) => new([new(ExcitationKind.Voltage, "IN", new SineWave(0, 1, 1000))], Stop: 30e-3, MaxStep: step);

        var tooLarge = await TraceOfAsync(Resistor, For(20e-6), "IN");

        Assert.Null(Assert.Single(tooLarge.Curves)!.Distortion);
        Assert.Equal(5e-6, tooLarge.Problem!.MaxStep);
        var enough = await TraceOfAsync(Resistor, For(tooLarge.Problem.MaxStep!.Value), "IN");
        Assert.Null(enough.Problem);
        Assert.NotNull(Assert.Single(enough.Curves)!.Distortion);
    }

    [Theory]
    [InlineData(SpectrumWindow.BlackmanHarris)]
    [InlineData(SpectrumWindow.Hann)]
    [InlineData(SpectrumWindow.Rectangular)]
    public async Task What_the_design_says_is_what_is_measured_and_it_makes_no_other_measurement_of_it(SpectrumWindow window)
    {
        var sine = Resistor.SetTransient(new([new(ExcitationKind.Voltage, "IN", new SineWave(0, 1, 1000))], Stop: 30e-3));
        var chosen = sine.SetSpectrum(new(Periods: 8, EndsAt: 20e-3, UpTo: 5000, window));

        var view = await (await AnalysisOfAsync(chosen)).GetSetupAsync(Guid.Empty, null, [], Token);
        var analysis = await AnalysisOfAsync(chosen);
        var result = (await analysis.MeasureAsync(await analysis.PrepareAsync(Guid.Empty, null, [], null, true, Token), Token).LastAsync(Token)).Result!;

        var trace = Assert.Single(result.Spectrum!.Traces);
        Assert.Equal((8, 12e-3, 20e-3, window), (trace.Stretch!.Periods, Math.Round(trace.Stretch.From, 9), trace.Stretch.To, trace.Stretch.Window));
        Assert.Equal(trace.Stretch.From, view.Spectrum.Stretch!.From);
        Assert.Equal(40, trace.Curves[0]!.Values.Count);
        Assert.Equal(Math.Sqrt(0.5), trace.Curves[0]!.Reference!.Rms, 1e-4);
        Assert.Contains("H10", trace.Problem!.Message, StringComparison.Ordinal);
        Assert.Equal(view.Inputs, result.Inputs);
        Assert.Equal(view.Inputs, (await (await AnalysisOfAsync(sine)).GetSetupAsync(Guid.Empty, null, [], Token)).Inputs);
    }

    [Fact]
    public async Task The_AI_gets_the_measures_and_the_values_only_when_it_asks()
    {
        var analysis = await AnalysisOfAsync(Resistor.SetTransient(new([new(ExcitationKind.Voltage, "IN", new SineWave(0, 1, 1000))], Stop: 30e-3)));

        var report = await analysis.MeasureSpectrumAsync(Guid.Empty, null, [], hasValues: false, Token);
        var all = await analysis.MeasureSpectrumAsync(Guid.Empty, null, [], hasValues: true, Token);

        var curve = report.Spectrum.Traces[0].Curves[0]!;
        Assert.Empty(curve.Values);
        Assert.Equal(1, curve.Peaks[0].Harmonic);
        Assert.Equal(200, all.Spectrum.Traces[0].Curves[0]!.Values.Count);
    }
}
