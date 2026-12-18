using System.ComponentModel;
using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>One moment of one trace of a result, to look at in the whole circuit, with what is around it.</summary>
/// <param name="Seconds">Exactly as the result has it.</param>
/// <param name="Trace">The value of the parameter. Null when there is only one trace.</param>
/// <param name="From">From where to look around, in s.</param>
/// <param name="To">Up to where, in s.</param>
/// <param name="Inputs">Those of the result. When they are others now, it would be another moment.</param>
public sealed record TransientPoint(double Seconds, decimal? Trace, double From, double To, string Inputs);

/// <summary>
/// Everything in the circuit at a number of moments after each other, so that somebody can go through them without asking
/// again. All of them are steps that the simulator took: nothing is made up in between.
/// </summary>
/// <param name="From">From where to where the lowest, the highest and the average of every reading are, in s.</param>
/// <param name="Seconds">When each frame is. The moment that was asked for is one of them, as are the extremes of the channels.</param>
/// <param name="Frame">The place of the moment that was asked for.</param>
/// <param name="Things">What was measured of every part and net, at the moment that was asked for.</param>
/// <param name="Stretches">Every stretch of wire without a branch, at the moment that was asked for.</param>
/// <param name="Readings">Every reading in the things, over all frames.</param>
/// <param name="Currents">
/// What runs through every stretch of wire in every frame, the way its arrow in the drawing points. Below 0 it runs back. Null
/// when the schematic does not tell how the current divides.
/// </param>
/// <param name="LeastAmps">Below this a current is too small for an arrow.</param>
/// <param name="Drawing">The schematic with room for the longest value of every reading: what it is, differs for every frame.</param>
public sealed record TransientFilm(
    int Version,
    TransientPoint At,
    double From,
    double To,
    IReadOnlyList<double> Seconds,
    int Frame,
    IReadOnlyList<MeasuredThing> Things,
    IReadOnlyList<MeasuredStretch> Stretches,
    IReadOnlyList<FilmedReading> Readings,
    IReadOnlyList<IReadOnlyList<double>?> Currents,
    double LeastAmps,
    DrawingView Drawing)
{
    /// <summary>The schematic at the moment that was asked for, with its values in it: for a screenshot.</summary>
    internal Drawing? Moment { get; init; }

    /// <summary>More does not make it smoother, and takes longer to get.</summary>
    private const int MostFrames = 500;

    /// <summary>Two times that are closer than this part of a step are the same.</summary>
    private const double SameStep = 1e-3;

    /// <param name="channels">What somebody looks at: the extremes of these are always in it.</param>
    /// <param name="exceeded">The parts that get more than they can take in this trace, at this moment or not.</param>
    internal static TransientFilm Of(
        int version, TransientPoint point, TransientTime time, Design design, TransientMeasurement measured, IReadOnlyList<AvailableReading> channels,
        IReadOnlySet<string> exceeded)
    {
        var (driven, solution) = (measured.Driven, measured.Solution!);
        var readings = new TransientReadings(driven, solution);
        var (from, to) = (Math.Max(point.From, time.Start), Math.Min(point.To, time.Stop));
        if (!(from < to))
        {
            throw new DomainException("The part to look at has to end after it begins.");
        }

        var (first, last) = (PlaceOf(solution.Seconds, from), PlaceOf(solution.Seconds, to));
        var chosen = PlaceOf(solution.Seconds, point.Seconds);
        if (Math.Abs(solution.Seconds[chosen] - point.Seconds) > SameStep * time.MaxStep)
        {
            throw new DomainException("The measurement has no such moment.");
        }

        (first, last) = (Math.Min(first, chosen), Math.Max(last, chosen));
        var frames = FramesOf(first, last, chosen);
        var circuit = driven.At(solution.Seconds[chosen]);
        var things = MeasuredThing.Of(OperatingPointReadings.Of(circuit, solution.At(chosen)), isOverTime: true);
        var filmed = AvailableReading.Of(things).Select(reading => FilmedReading.Of(reading, solution.Seconds, readings.CurveOf(reading), frames, first, last)).ToList();

        var into = IntoPins();
        var routes = WireCurrents.RoutesIn(design);
        var currents = routes.Select(route => route.Flow is { } flow
            ? frames.Select(k => OperatingPointReadings.Short(flow.Pins.Sum(pin => into[pin](k)))).ToArray()
            : null).ToList();
        var sizes = currents.Select(amps => amps is null ? 0 : amps.Max(Math.Abs)).ToList();

        // The arrow has the place and the direction of the stretch, and everything is as large as it gets.
        var stretches = routes.Zip(sizes, (route, amps) => new WireStretch(
            route.Pieces, route.Series, route.Flow is { } flow ? new(flow.From, flow.To, amps) : null)).ToList();
        var now = routes.Zip(currents, (route, amps) => new WireStretch(
            route.Pieces, route.Series, route.Flow is { } flow ? new(flow.From, flow.To, Math.Abs(amps![frames.IndexOf(chosen)])) : null)).ToList();
        return new(
            version,
            point,
            solution.Seconds[first],
            solution.Seconds[last],
            [.. frames.Select(k => solution.Seconds[k])],
            frames.IndexOf(chosen),
            things,
            MeasuredStretch.Of(design, circuit, things, now),
            filmed,
            currents,
            ReadingsDrawing.LeastAmpsOf(sizes.Max()),
            DrawingView.Of(ReadingsDrawing.Of(design, LongestOf(things, filmed, currents), stretches, exceeded)))
        {
            Moment = ReadingsDrawing.Of(design, DrawnReadings.Of(things), now, exceeded),
        };

        List<int> FramesOf(int first, int last, int chosen)
        {
            var seconds = solution.Seconds[first..(last + 1)];
            double?[][] curves = [.. channels.Select(channel => readings.CurveOf(channel)[first..(last + 1)])];
            return [.. TransientSummary.Of(seconds, curves, MostFrames).Select(k => k + first).Append(chosen).Distinct().Order()];
        }

        Dictionary<PinId, Func<int, double>> IntoPins()
        {
            var into = new Dictionary<PinId, Func<int, double>>();
            foreach (var (at, amps) in TransientReadings.CurrentsInto(driven.Circuit, solution, readings))
            {
                into[at.Pin] = into.TryGetValue(at.Pin, out var other) ? k => other(k) + amps(k) : amps;
            }

            // A part that does not count in the circuit takes nothing.
            foreach (var pin in design.Parts.Values.SelectMany(part => part.PinEnds))
            {
                into.TryAdd(pin.Pin, _ => 0);
            }

            return into;
        }
    }

    internal static int PlaceOf(double[] seconds, double time)
    {
        var place = Array.BinarySearch(seconds, time);
        if (place >= 0)
        {
            return place;
        }

        var after = Math.Min(~place, seconds.Length - 1);
        return after > 0 && time - seconds[after - 1] < seconds[after] - time ? after - 1 : after;
    }

    /// <summary>The longest text of every reading over all frames, so that nothing moves when they go by.</summary>
    private static DrawnReadings LongestOf(
        IReadOnlyList<MeasuredThing> things, IReadOnlyList<FilmedReading> filmed, IReadOnlyList<double[]?> currents)
    {
        var values = filmed.ToDictionary(reading => reading.Name, reading => reading.Values);
        return new(
            [
                .. from thing in things
                   where thing.Group == ReadingGroup.Nets
                   select (thing.Name, Longest(values[thing.Name], "V")),
            ],
            [
                .. from thing in things
                   where thing.Group is ReadingGroup.Transistors or ReadingGroup.Diodes
                   select (thing.Name, Longest(values[$"P({thing.Name})"], "W")),
            ],
            HasDirection: true,
            [.. currents.Select(amps => amps is null ? "" : Longest(amps.Select(value => (double?)Math.Abs(value)), "A"))]);
    }

    private static string Longest(IEnumerable<double?> values, string unit) =>
        values.Select(value => Quantity.Text(value ?? 0, unit)).MaxBy(text => TextItem.WidthOf(text, 1))!;
}

/// <param name="Values">In every frame. Null where there is none.</param>
/// <param name="Min">Over all steps from the first frame to the last, also those that are no frame.</param>
/// <param name="Mean">Weighed by how long it lasts, over the same steps. Null when there is not always a value.</param>
/// <param name="Shape">Its course in a small picture, with its own highest and lowest. Null for what no picture is made of.</param>
public sealed record FilmedReading(
    string Name,
    string Unit,
    IReadOnlyList<double?> Values,
    double? Min,
    double? Max,
    [property: Description("With its sign: of a current that goes back and forth it is 0.")] double? Mean,
    FilmedShape? Shape)
{
    private const int PointsOfShape = 160;

    internal static FilmedReading Of(AvailableReading reading, double[] seconds, double?[] curve, IReadOnlyList<int> frames, int first, int last)
    {
        var (part, times) = (curve[first..(last + 1)], seconds[first..(last + 1)]);
        var hasShape = reading.Group == ReadingGroup.Nets || reading.Unit == "A";
        var places = hasShape ? TransientSummary.Of(times, [part], PointsOfShape) : [];
        return new(
            reading.Name,
            reading.Unit,
            [.. frames.Select(k => Short(curve[k]))],
            Short(part.Min()),
            Short(part.Max()),
            Array.Exists(part, value => value is null) ? null : Short(TimeAverage.Of(times, k => part[k]!.Value, times[0], times[^1])),
            hasShape ? new([.. places.Select(k => times[k])], [.. places.Select(k => Short(part[k]))]) : null);
    }

    private static double? Short(double? value) => value is { } number ? OperatingPointReadings.Short(number) : null;
}

public sealed record FilmedShape(IReadOnlyList<double> Seconds, IReadOnlyList<double?> Values);
