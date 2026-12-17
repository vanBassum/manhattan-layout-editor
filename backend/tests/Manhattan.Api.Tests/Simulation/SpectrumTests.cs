using Manhattan.Application.Simulation;
using Manhattan.Application.Spectra;
using Manhattan.Domain.Simulation;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>How a spectrum is made of the steps of a simulator, on curves of which every frequency is known.</summary>
public sealed class SpectrumTests
{
    private const double Hertz = 1000;

    /// <summary>Steps that are not equally long, as those of a simulator.</summary>
    private static double[] StepsTo(double stop, int perPeriod)
    {
        var count = (int)(stop * Hertz * perPeriod);
        return [.. Enumerable.Range(0, count + 1).Select(k => k == count ? stop : (k + (0.3 * Math.Sin(k))) * stop / count).Select(time => Math.Max(0, time))];
    }

    private static double Decibels(double part) => 20 * Math.Log10(part);

    private static double SineAt(double hertz, double seconds) => Math.Sin(2 * Math.PI * hertz * seconds);

    [Theory]
    [InlineData(SpectrumWindow.BlackmanHarris)]
    [InlineData(SpectrumWindow.Hann)]
    [InlineData(SpectrumWindow.Rectangular)]
    public void The_level_of_a_sine_is_its_RMS_and_the_direct_value_is_apart(SpectrumWindow window)
    {
        var seconds = StepsTo(30e-3, perPeriod: 4000);

        var spectrum = Spectrum.Of(seconds, [.. seconds.Select(t => 2.5 + SineAt(Hertz, t))], 10e-3, 30e-3, 10e3, window);

        Assert.Equal(2.5, spectrum.Direct, 1e-6);
        Assert.Equal(50, spectrum.Spacing, 1e-9);
        Assert.Equal(201, spectrum.Rms.Length);
        Assert.Equal(Math.Sqrt(0.5), spectrum.Rms[20], 1e-6);
        Assert.True(spectrum.Beyond < 1e-3, $"{spectrum.Beyond} is beyond.");
        Assert.All(spectrum.Rms.Index().Where(value => Math.Abs(value.Index - 20) > 3), value => Assert.True(value.Item < 1e-6, $"{value} is too high."));
    }

    [Theory]
    [InlineData(200, 0.15)]
    [InlineData(1000, 0.01)]
    public void Small_harmonics_are_found_back(int perPeriod, double allowed)
    {
        double[] levels = [-60, -80, -100, -110];
        var seconds = StepsTo(30e-3, perPeriod);
        double At(double t) => SineAt(Hertz, t) + levels.Index().Sum(level => Math.Pow(10, level.Item / 20) * SineAt((level.Index + 2) * Hertz, t));

        var spectrum = Spectrum.Of(seconds, Array.ConvertAll(seconds, At), 10e-3, 30e-3, 10e3, SpectrumWindow.BlackmanHarris);

        var harmonics = HarmonicSet.Of(spectrum, periods: 20, highest: 5).Rms;
        Assert.All(levels.Index(), level => Assert.Equal(level.Item, Decibels(harmonics[level.Index + 1] / harmonics[0]), allowed));
    }

    [Theory]
    [InlineData(997)]
    [InlineData(1000)]
    public void Whole_periods_do_not_leak_whatever_the_frequency(double hertz)
    {
        var seconds = StepsTo(40e-3, perPeriod: 4000);

        var spectrum = Spectrum.Of(
            seconds, [.. seconds.Select(t => SineAt(hertz, t))], 40e-3 - (20 / hertz), 40e-3, 10 * hertz, SpectrumWindow.Rectangular);

        Assert.Equal(hertz, 20 * spectrum.Spacing, 1e-6);
        Assert.True(HarmonicSet.Of(spectrum, 20, 10).Distortion < 1e-6);
    }

    [Fact]
    public void Of_too_many_frequencies_the_peaks_of_every_curve_are_kept()
    {
        double[] seconds = [.. Enumerable.Range(0, 200_001).Select(k => k * 5e-6)];
        var setup = new TransientSetup([new(ExcitationKind.Voltage, "IN", new SineWave(0, 1, 50))], Stop: 1, MaxStep: 5e-6);
        var driven = new DrivenCircuit(new(Circuits.Of("R1 resistor 1k IN GND").SetSource("IN", 0)), setup.Signals, StartPoint.Rest);
        (string, double?[]) Curve(double hertz) => ("V", [.. seconds.Select(t => (double?)(SineAt(50, t) + (1e-3 * SineAt(hertz, t))))]);

        var trace = SpectrumMeasurement.Of(new(Periods: 50, UpTo: 10e3), driven, setup, new(0, 1, 5e-6), [Curve(4321), Curve(4322), ("W", [])], seconds, null);

        Assert.InRange(trace.Hertz.Count, 5000, 10_000);
        Assert.Equal(trace.Hertz.Count, trace.Curves[0]!.Values.Count);
        Assert.Equal(1e-3 / Math.Sqrt(2), trace.Curves[0]!.Values[trace.Hertz.ToList().IndexOf(4321)], 1e-6);
        Assert.Equal(1e-3 / Math.Sqrt(2), trace.Curves[1]!.Values[trace.Hertz.ToList().IndexOf(4322)], 1e-6);
        Assert.Null(trace.Curves[2]);
    }

    [Fact]
    public void What_is_too_fast_to_see_is_told()
    {
        // 1 kHz with an oscillation of 11 MHz on it, followed by the simulator with the steps that it needs.
        const double oscillation = 11e6;
        double[] seconds = [.. Enumerable.Range(0, 400_001).Select(k => k * 5e-9)];
        double?[] values = [.. seconds.Select(t => (double?)(SineAt(20e3, t) + (0.05 * SineAt(oscillation, t))))];
        var setup = new TransientSetup([new(ExcitationKind.Voltage, "IN", new SineWave(0, 1, 20e3))], Stop: 2e-3, MaxStep: 250e-9);
        var driven = new DrivenCircuit(new(Circuits.Of("R1 resistor 1k IN GND").SetSource("IN", 0)), setup.Signals, StartPoint.Rest);

        var curve = Assert.Single(SpectrumMeasurement.Of(new(), driven, setup, new(0, 2e-3, 250e-9), [("V", values)], seconds, null).Curves)!;

        Assert.Equal(20, curve.Reference!.Hertz / 1000, 6);
        Assert.Contains("35 mV RMS above 200 kHz", Assert.Single(curve.Warnings), StringComparison.Ordinal);
        Assert.Null(curve.Limit);
    }
}
