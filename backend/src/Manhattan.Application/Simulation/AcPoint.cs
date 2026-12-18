using System.Numerics;
using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>One frequency of one trace of a result, to look at in the whole circuit.</summary>
/// <param name="Hertz">Exactly as the result has it.</param>
/// <param name="Trace">The value of the parameter. Null when there is only one trace.</param>
/// <param name="Inputs">Those of the result. When they are others now, it would be another point.</param>
public sealed record AcPoint(double Hertz, decimal? Trace, string Inputs);

/// <summary>The small signals at one frequency, everywhere in the circuit, and the schematic with those in it.</summary>
/// <param name="Things">Every reading, with its amplitude as the value.</param>
/// <param name="Stretches">Every stretch of wire without a branch.</param>
/// <param name="Shapes">Every reading over all frequencies of this trace, to see at a glance.</param>
public sealed record DrawnAcPoint(
    int Version,
    AcPoint At,
    IReadOnlyList<MeasuredThing> Things,
    IReadOnlyList<MeasuredStretch> Stretches,
    IReadOnlyList<AcShape> Shapes,
    DrawingView Drawing)
{
    /// <summary>The drawing, for a screenshot.</summary>
    internal Drawing? Picture { get; init; }

    /// <param name="k">The place of the frequency.</param>
    internal static DrawnAcPoint Of(int version, AcPoint point, int k, Design design, Circuit circuit, Excitation excitation, AcMeasurement measured)
    {
        var solution = measured.Solution!;
        var (at, beside) = (new AcReadings(circuit, excitation, solution.Waves), new AcReadings(circuit, excitation, solution.Beside));
        var things = at.ThingsAt(k);
        var ampsInto = AcCurrents.IntoPins(circuit, excitation, solution.Waves, k);

        // Two currents that cancel out leave their rounding, and that is no signal.
        var stretches = WireCurrents.Of(design, ampsInto).Select(stretch =>
            stretch.Current is { } current && !at.IsAudible(current.Phasor, "A", k) ? stretch with { Current = current with { Phasor = Complex.Zero } } : stretch).ToList();
        var drawing = ReadingsDrawing.Of(design, DrawnReadings.Of(things), stretches, new HashSet<string>());
        return new(
            version,
            point,
            things,
            MeasuredStretch.Of(design, circuit, things, stretches, ampsInto),
            [.. things.SelectMany(thing => thing.Readings).Select(reading => AcShape.Of(at, beside, reading, k))],
            DrawingView.Of(drawing))
        { Picture = drawing };
    }
}

/// <summary>
/// The course of a reading over the frequency, with no more points than a small picture needs. The highest, the lowest and
/// the one that is looked at are always among them, so that a sharp resonance is not left out.
/// </summary>
/// <param name="Amplitude">Null where there is no signal.</param>
/// <param name="Phase">In degrees, without jumps.</param>
/// <param name="Point">The place of the frequency that is looked at.</param>
public sealed record AcShape(
    string Name, string Unit, IReadOnlyList<double> Hertz, IReadOnlyList<double?> Amplitude, IReadOnlyList<double?> Phase, int Point)
{
    private const int Steps = 40;

    internal static AcShape Of(AcReadings at, AcReadings beside, NamedReading reading, int point)
    {
        var response = AcResponse.Of(at, beside, reading.Name, null);
        var heard = Enumerable.Range(0, at.Count).Where(k => response.Magnitude[k] is not null).ToList();
        var places = Enumerable.Range(0, Steps + 1).Select(step => step * (at.Count - 1) / Steps).Append(point)
            .Concat(heard.Count == 0 ? [] : new[] { heard.MaxBy(k => response.Magnitude[k]), heard.MinBy(k => response.Magnitude[k]) })
            .Distinct().Order().ToList();
        return new(
            reading.Name,
            reading.Unit,
            [.. places.Select(k => OperatingPointReadings.Short(at.HertzAt(k)))],
            [.. places.Select(k => Short(response.Magnitude[k]))],
            [.. places.Select(k => Short(response.UnwrappedPhase[k]))],
            places.IndexOf(point));
    }

    private static double? Short(double? value) => value is { } number ? OperatingPointReadings.Short(number) : null;
}
