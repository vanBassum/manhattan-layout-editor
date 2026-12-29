using System.Globalization;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

public enum PlotKind
{
    Sweep,
    FrequencyResponse,
    Transient,
    Spectrum,
}

/// <summary>What a graph shows, besides the setup of the design.</summary>
public sealed record PlotRequest
{
    public required PlotKind Analysis { get; init; }

    public int? Version { get; init; }

    public IReadOnlyList<CircuitEdit> Temporary { get; init; } = [];

    /// <summary>The readings to show; for a sweep also a formula with them, and for a frequency response also a ratio, such as "VOUT/VIN". Null: the channels of the design, or what its first plotter shows.</summary>
    public IReadOnlyList<string>? Channels { get; init; }

    /// <summary>Of a frequency response: what to show of every channel. Null: gain and phase.</summary>
    public IReadOnlyList<AcQuantity>? Quantities { get; init; }

    /// <summary>What a sweep changes. Null: the sweeper on the bench.</summary>
    public SweepData? Sweep { get; init; }

    /// <summary>The reading along x in a sweep, or a formula. Null: as the first plotter has it when that says what to show, and else what the sweep changes.</summary>
    public string? Along { get; init; }

    /// <summary>[from, to] along x. Of a frequency response or over the time, that part is measured in detail.</summary>
    public IReadOnlyList<double>? X { get; init; }

    /// <summary>[from, to] of the left axis.</summary>
    public IReadOnlyList<double>? Y { get; init; }

    /// <summary>[from, to] of the right axis.</summary>
    public IReadOnlyList<double>? Y2 { get; init; }

    /// <summary>Whether the horizontal axis is logarithmic. Null: as the analysis has it.</summary>
    public bool? LogX { get; init; }

    /// <summary>Whether the left axis is logarithmic.</summary>
    public bool LogY { get; init; }

    /// <summary>Whether the right axis is logarithmic.</summary>
    public bool LogY2 { get; init; }

    public int Width { get; init; } = 1200;

    public int Height { get; init; } = 675;

    public Theme Theme { get; init; }
}

/// <param name="Caption">What is in it, for who cannot see it as well: axes, curves, and what to look out for.</param>
public sealed record PlotPicture(byte[] Png, string Caption);

/// <summary>
/// The graphs of the measurements, as pictures: for an assistant to see what the user sees. Every graph is measured by the
/// analysis itself, with the setup of the design; this only decides what goes on which axis.
/// </summary>
public sealed class Plots(IProjectRepository projects, SweepRunner sweep, AcAnalysis ac, TransientAnalysis transient, IDrawingRenderer renderer)
{
    private const int MostChannels = 8;

    public async Task<PlotPicture> PlotAsync(Guid id, PlotRequest request, CancellationToken cancellationToken)
    {
        if (request is not { Width: >= 400 and <= 2400, Height: >= 300 and <= 1600 })
        {
            throw new DomainException("A graph is from 400 to 2400 pixels wide and from 300 to 1600 high.");
        }

        if (request.Channels is { Count: > MostChannels })
        {
            throw new DomainException($"A graph shows at most {MostChannels} channels.");
        }

        var (from, to) = RangeOf(request.X, "x");
        var chart = request.Analysis switch
        {
            PlotKind.Sweep => await SweepAsync(id, request, cancellationToken),
            PlotKind.FrequencyResponse => await FrequencyResponseAsync(id, request, from, to, cancellationToken),
            PlotKind.Transient => await TransientAsync(id, request, from, to, cancellationToken),
            _ => await SpectrumAsync(id, request, cancellationToken),
        };
        var heights = new[] { RangeOf(request.Y, "y"), RangeOf(request.Y2, "y2") };
        var logs = new[] { request.LogY, request.LogY2 };
        chart = chart with
        {
            X = chart.X with { From = from ?? chart.X.From, To = to ?? chart.X.To, IsLog = request.LogX ?? chart.X.IsLog },
            Y = [.. chart.Y.Select((axis, k) => axis with { From = heights[k].From ?? axis.From, To = heights[k].To ?? axis.To, IsLog = axis.IsLog || logs[k] })],
        };
        var png = renderer.RenderPng(ChartDrawing.Of(chart, request.Width, request.Height), 1, request.Theme);
        return new(png, CaptionOf(chart));
    }

    private async Task<Chart> SweepAsync(Guid id, PlotRequest request, CancellationToken cancellationToken)
    {
        // Without a choice it shows what the first plotter does.
        var saved = (await projects.LoadAsync(id, request.Version, cancellationToken)).Version.Design;
        var plotter = request.Channels is null
            ? DesignEdit.ApplyAll(saved, request.Temporary).Bench.Plotters.Values.FirstOrDefault(plotter => plotter.X.Length > 0 && plotter.Y.Length > 0)
            : null;
        var along = request.Along ?? plotter?.X;
        var shown = request.Channels ?? (plotter is null ? null : [plotter.Y]);
        if (along is not null && shown is null)
        {
            throw new DomainException($"Say which channels to show along {along}.");
        }

        var result = await sweep.MeasureAsync(
            id, request.Version, request.Temporary, request.Sweep, along is null ? shown : [.. shown!, along], cancellationToken);
        var length = result.X.Values.Count;
        var traces = result.Traces?.Values ?? [];
        var x = along is null ? null : result.Columns.First(column => column.Name == along);

        // Along a reading each trace has its own values of x, in the order of the sweep: a point without one is left out.
        IReadOnlyList<double> XOf(int trace) => x is null
            ? [.. result.X.Values.Select(value => (double)value)]
            : [.. x.Values.Skip(trace * length).Take(length).Select(value => value ?? double.NaN)];

        var curves = new List<(string Name, string Unit, IReadOnlyList<double> X, IReadOnlyList<double?> Y)>();
        foreach (var column in result.Columns.Where(column => column != x || shown!.Contains(column.Name)))
        {
            for (var t = 0; t < Math.Max(1, traces.Count); t++)
            {
                var name = traces.Count == 0 ? column.Name : $"{column.Name}, {result.Traces!.Name} = {Quantity.Text((double)traces[t], result.Traces.Unit)}";
                var xs = XOf(t);
                curves.Add((name, column.Unit, xs, [.. column.Values.Skip(t * length).Take(length).Select((value, k) => double.IsNaN(xs[k]) ? null : value)]));
            }
        }

        var axis = x is null ? new ChartAxis(result.X.Name, result.X.Unit) : new ChartAxis(x.Name, x.Unit);
        return ChartOf($"DC sweep, version {result.Version}", axis, curves, Notes(result.Failed.Select(point => point.Reason)));
    }

    private async Task<Chart> FrequencyResponseAsync(Guid id, PlotRequest request, double? from, double? to, CancellationToken cancellationToken)
    {
        var temporary = request.Temporary;
        if (request.Channels is { } channels)
        {
            var quantities = request.Quantities ?? [AcQuantity.Gain, AcQuantity.Phase];
            temporary =
            [
                .. temporary,
                new SetAcChannels
                {
                    Channels =
                    [
                        .. from channel in channels
                           let ratio = channel.Split('/', 2, StringSplitOptions.TrimEntries)
                           from quantity in quantities
                           select new AcChannelData
                           {
                               Reading = ratio[0],
                               Reference = ratio.Length > 1 ? ratio[1] : null,

                               // A reading by itself has no gain: it has a magnitude.
                               Quantity = quantity == AcQuantity.Gain && ratio.Length == 1 ? AcQuantity.Magnitude : quantity,
                           },
                    ],
                },
            ];
        }

        var result = await ac.MeasureAsync(id, request.Version, temporary, null, from, to, cancellationToken, MostPoints(request));
        var traces = result.Traces?.Values ?? [];
        var curves = new List<(string Name, string Unit, IReadOnlyList<double> X, IReadOnlyList<double?> Y)>();
        foreach (var response in result.Responses)
        {
            var name = response.Reference is null ? response.Reading : $"{response.Reading}/{response.Reference}";
            for (var t = 0; t < response.Traces.Count; t++)
            {
                var trace = traces.Count == 0 ? "" : $", {result.Traces!.Name} = {Quantity.Text((double)traces[t], result.Traces.Unit)}";
                var each = response.Traces[t];
                foreach (var (quantity, unit, values) in new (string, string, IReadOnlyList<double?>?)[]
                {
                    ("gain", "dB", each.Gain),
                    ("magnitude", response.Unit, each.Magnitude),
                    ("phase", "°", each.Phase),
                    ("phase", "°", each.UnwrappedPhase),
                    ("group delay", "s", each.GroupDelay),
                })
                {
                    if (values is not null)
                    {
                        curves.Add(($"{name} {quantity}{trace}", unit, result.Frequencies, values));
                    }
                }
            }
        }

        return ChartOf(
            $"Frequency response, version {result.Version}",
            new("Frequency", "Hz", result.Ac.IsLogarithmic),
            curves,
            Notes([.. result.Failed.Select(trace => trace.Reason), .. result.Responses.SelectMany(response => response.Traces).SelectMany(curves => curves.Warnings)]));
    }

    private async Task<Chart> TransientAsync(Guid id, PlotRequest request, double? from, double? to, CancellationToken cancellationToken)
    {
        var result = await transient.MeasureAsync(id, request.Version, WithChannels(request), from, to, cancellationToken, MostPoints(request));
        var traces = result.Traces?.Values ?? [];
        var curves = new List<(string Name, string Unit, IReadOnlyList<double> X, IReadOnlyList<double?> Y)>();
        for (var r = 0; r < result.Readings.Count; r++)
        {
            for (var t = 0; t < result.Curves.Count; t++)
            {
                if (result.Curves[t].Curves is { Count: > 0 } measured)
                {
                    var name = traces.Count == 0 ? result.Readings[r].Reading : $"{result.Readings[r].Reading}, {result.Traces!.Name} = {Quantity.Text((double)traces[t], result.Traces.Unit)}";
                    curves.Add((name, result.Readings[r].Unit, result.Curves[t].Seconds, measured[r].Values));
                }
            }
        }

        return ChartOf(
            $"Transient, version {result.Version}",
            new("Time", "s"),
            curves,
            Notes([.. result.Failed.Select(trace => trace.Reason), .. result.Curves.SelectMany(trace => trace.Curves).SelectMany(curve => curve.Warnings)]));
    }

    private async Task<Chart> SpectrumAsync(Guid id, PlotRequest request, CancellationToken cancellationToken)
    {
        var report = await transient.MeasureSpectrumAsync(id, request.Version, WithChannels(request), true, cancellationToken);
        var traces = report.Traces?.Values ?? [];
        var curves = new List<(string Name, string Unit, IReadOnlyList<double> X, IReadOnlyList<double?> Y)>();
        var marks = new List<ChartMark>();
        double? floor = null;
        var problems = new List<string>();
        for (var t = 0; t < report.Spectrum.Traces.Count; t++)
        {
            var trace = report.Spectrum.Traces[t];
            if (trace.Problem is { } problem)
            {
                problems.Add(problem.Message);
            }

            for (var r = 0; r < trace.Curves.Count; r++)
            {
                if (trace.Curves[r] is not { Reference: { Rms: > 0 } reference } curve)
                {
                    continue;
                }

                var name = traces.Count == 0 ? report.Readings[r].Reading : $"{report.Readings[r].Reading}, {report.Traces!.Name} = {Quantity.Text((double)traces[t], report.Traces.Unit)}";
                var color = curves.Count;
                curves.Add((name, "dBc", trace.Hertz, [.. curve.Values.Select(value => value > 0 ? 20 * Math.Log10(value / reference.Rms) : (double?)null)]));
                marks.AddRange(curve.Harmonics.Where(harmonic => !harmonic.IsBelowLimit)
                    .Select(harmonic => new ChartMark(harmonic.Hertz, harmonic.Decibels, $"H{harmonic.Number}", color)));
                if (curve.Limit is > 0 and var limit)
                {
                    floor = Math.Max(floor ?? double.NegativeInfinity, 20 * Math.Log10(limit / reference.Rms));
                }

                problems.AddRange(curve.Warnings);
                if (curve.Distortion is { } distortion)
                {
                    problems.Add(string.Create(
                        CultureInfo.InvariantCulture, $"THD of {name}: {(distortion.IsBelowLimit ? "below " : "")}{distortion.Percent:G3}%."));
                }
            }
        }

        if (curves.Count == 0)
        {
            throw new DomainException($"There is no spectrum to show. {string.Join(' ', problems)}".Trim());
        }

        // Far below the limit there is nothing to see: the curves end there, and so does the axis.
        var lowest = Math.Max(-200, (floor ?? -160) - 30);
        var chart = ChartOf($"Spectrum, version {report.Version}", new("Frequency", "Hz"), curves, Notes(problems));
        return chart with
        {
            Y = [chart.Y[0] with { From = lowest, To = 10 }],
            Marks = marks,
            Floor = floor,
        };
    }

    private static IReadOnlyList<CircuitEdit> WithChannels(PlotRequest request) => request.Channels is { } channels
        ? [.. request.Temporary, new SetTransientChannels { Channels = [.. channels.Select(reading => new ChannelData { Reading = reading })] }]
        : request.Temporary;

    /// <summary>A few for every pixel: more cannot be seen, and the extremes are always among them.</summary>
    private static int MostPoints(PlotRequest request) => request.Width * 2;

    /// <summary>The curves on an axis for each unit, the first on the left.</summary>
    private static Chart ChartOf(
        string title,
        ChartAxis x,
        IReadOnlyList<(string Name, string Unit, IReadOnlyList<double> X, IReadOnlyList<double?> Y)> curves,
        IReadOnlyList<string> notes)
    {
        if (curves.Count == 0)
        {
            throw new DomainException($"There is nothing to show. {string.Join(' ', notes)}".Trim());
        }

        var units = curves.Select(curve => curve.Unit).Distinct().ToList();
        if (units.Count > 2)
        {
            throw new DomainException(
                $"A graph has two axes, and these channels have {units.Count} units: {string.Join(", ", units.Select(unit => unit.Length == 0 ? "none" : unit))}. Choose channels with at most two.");
        }

        return new Chart(
            title,
            x,
            [.. units.Select(unit => new ChartAxis(NameOf(unit), unit))],
            [.. curves.Select((curve, k) => new ChartCurve(curve.Name, curve.X, curve.Y, units.IndexOf(curve.Unit), k))])
        {
            Notes = notes,
        };
    }

    private static string NameOf(string unit) => unit switch
    {
        "V" => "Voltage",
        "A" => "Current",
        "W" => "Power",
        "Ω" => "Impedance",
        "dB" => "Gain",
        "dBc" => "Level",
        "°" => "Phase",
        "s" => "Delay",
        "" => "Ratio",
        _ => unit,
    };

    private static (double? From, double? To) RangeOf(IReadOnlyList<double>? range, string axis) => range switch
    {
        null => (null, null),
        [var from, var to] when double.IsFinite(from) && double.IsFinite(to) && from < to => (from, to),
        _ => throw new DomainException($"The range of {axis} is [from, to], with from below to."),
    };

    private static IReadOnlyList<string> Notes(IEnumerable<string> notes) => [.. notes.Distinct().Take(6)];

    private static string CaptionOf(Chart chart)
    {
        var lines = new List<string> { chart.Title };
        lines.Add($"x: {chart.X.Label} ({chart.X.Unit}){(chart.X.IsLog ? ", logarithmic" : "")}.");
        lines.AddRange(chart.Y.Select((axis, k) => $"{(k == 0 ? "Left" : "Right")}: {axis.Label}{(axis.Unit.Length > 0 ? $" ({axis.Unit})" : "")}{(axis.IsLog ? ", logarithmic" : "")}: "
            + string.Join(", ", chart.Curves.Where(curve => curve.Axis == k).Select(curve => curve.Name)) + "."));
        if (chart.Floor is { } floor)
        {
            lines.Add(string.Create(CultureInfo.InvariantCulture, $"Grey: below {floor:F1} dBc, as large as the error of the calculation."));
        }

        lines.AddRange(chart.Notes);
        return string.Join('\n', lines);
    }
}
