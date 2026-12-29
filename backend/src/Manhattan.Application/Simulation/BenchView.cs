using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What a design is measured with.</summary>
public sealed record BenchView(
    int Version,
    IReadOnlyList<BenchSource> Sources,
    [property: Description("The instruments that drive the circuit between two terminals.")] IReadOnlyList<Supply> Supplies,
    [property: Description("The instruments that measure a voltage between two terminals.")] IReadOnlyList<Meter> Meters,
    [property: Description("The instruments that plot what the others read.")] IReadOnlyList<Plotter> Plotters,
    [property: Description("The instruments whose value goes through a range, for the formulas of others, such as \"S1.Value / 10\".")] IReadOnlyList<Sweeper> Sweepers,
    [property: Description("What an instrument can be connected to: every terminal, and ground.")] IReadOnlyList<string> Terminals,
    [property: Description("All trimmers of the design.")] IReadOnlyList<BenchTrimmer> Trimmers,
    [property: Description("Of all parts, in °C.")] double Temperature,
    [property: Description("Whether an environment on the bench sets that. Without one it is 25 °C.")] bool HasEnvironment,
    [property: Description("What the temperature of the environment follows from; the temperature itself then does not count. Empty without a formula.")] string EnvironmentFormula,
    IReadOnlyList<BenchModel> Models,
    [property: Description("What has to be known or done before anything can be measured.")] IReadOnlyList<CircuitGap> Missing,
    [property: Description("The nets that have no source and can get one.")] IReadOnlyList<string> FreeNets,
    [property: Description("How the parameters change in a sweep. Null when nobody set it; then measure_sweep makes a choice.")] SweepData? Sweep,
    [property: Description("What to look at in a graph. Null when nobody chose.")] IReadOnlyList<ChannelData>? Channels,
    [property: Description("What the horizontal axis of a sweep shows. Null: the parameter of the sweep.")] ChannelData? X,
    [property: Description("How the answer to small signals is measured. Null when nobody set it.")] AcData? Ac,
    [property: Description("What to look at over the frequency. Null when nobody chose.")] IReadOnlyList<AcChannelData>? AcChannels,
    [property: Description("The signals, and how long and how closely they are followed. Null when nobody set it.")] TransientData? Transient,
    [property: Description("What to look at over the time. Null when nobody chose.")] IReadOnlyList<ChannelData>? TransientChannels,
    [property: Description("Which part of that the spectrum is of. Null when nobody set it; then it is chosen by itself.")] SpectrumData? Spectrum)
{
    internal static BenchView Of(int version, Design design)
    {
        var bench = design.Bench;
        return new(
            version,
            [.. bench.Sources.Select(source => new BenchSource(source.Key, source.Value))],
            [.. bench.Supplies.Values],
            [.. bench.Meters.Values],
            [.. bench.Plotters.Values],
            [.. bench.Sweepers.Values],
            [
                .. design.Wiring.Labels.Where(label => label.Style is LabelStyle.Terminal or LabelStyle.Ground)
                    .Select(label => label.Name).Distinct().Order(Domain.NaturalOrder.Comparer),
            ],
            [
                .. design.Parts.Values.Where(part => part.Definition.Behavior == Behavior.Trimmer).Select(part => new BenchTrimmer(
                    part.Reference,
                    part.Value,
                    bench.Trimmers.TryGetValue(part.Reference, out var percent) ? percent : null)),
            ],
            bench.Temperature,
            bench.Environment is not null,
            bench.EnvironmentFormula,
            [
                .. bench.Models.Select(model => new BenchModel(
                    model.Key,
                    model.Value.Name,
                    model.Value.Kind,
                    model.Value.Origin,
                    [.. UsersOf(model.Key, design)],
                    model.Value.Parameters,
                    model.Value.Unused)),
            ],
            new Circuit(design).Gaps,
            [
                .. design.Wiring.Labels.Select(label => label.Name).Distinct()
                    .Where(net => !NetLabel.IsGround(net) && !bench.Sources.ContainsKey(net))
                    .Order(Domain.NaturalOrder.Comparer),
            ],
            bench.Sweep is { } sweep ? SweepData.Of(sweep) : null,
            bench.Channels is { } channels ? [.. channels.Select(ChannelData.Of)] : null,
            bench.X is { } x ? ChannelData.Of(x) : null,
            bench.Ac is { } ac ? AcData.Of(ac) : null,
            bench.AcChannels is { } acChannels ? [.. acChannels.Select(AcChannelData.Of)] : null,
            bench.Transient is { } transient ? TransientData.Of(transient) : null,
            bench.TransientChannels is { } transientChannels ? [.. transientChannels.Select(ChannelData.Of)] : null,
            bench.Spectrum is { } spectrum ? SpectrumData.Of(spectrum) : null);
    }

    private static IEnumerable<string> UsersOf(string value, Design design) => design.Parts.Values
        .Where(part => part.Definition.Behavior is Behavior.Npn or Behavior.Pnp or Behavior.Diode
            && part.Value.Equals(value, StringComparison.OrdinalIgnoreCase))
        .Select(part => part.Reference);
}

public sealed record BenchSource(string Net, double Volts);

public sealed record BenchTrimmer(
    string Reference,
    string Value,
    [property: Description("How far the wiper is from pin 1. Null when it is not set.")] double? Percent);

public sealed record BenchModel(
    [property: Description("The value of the parts it is for.")] string Value,
    string Name,
    ModelKind Kind,
    string Origin,
    IReadOnlyList<string> Parts,
    IReadOnlyDictionary<string, double> Parameters,
    [property: Description("What the model says as well, but the simulator has no use for.")] IReadOnlyList<string> Unused);
