using System.Collections.Immutable;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Simulation;

/// <summary>A circuit with what its sources do from t = 0.</summary>
/// <param name="Signals">Only those that do something. All other sources keep their direct value.</param>
public sealed record DrivenCircuit(Circuit Circuit, ImmutableArray<Signal> Signals, StartPoint Start)
{
    /// <summary>Periods that differ less than this part are the same.</summary>
    private const double Rounding = 1e-6;

    /// <param name="design">With how it is measured on its bench.</param>
    public static DrivenCircuit Of(Design design) => new(
        new(design),
        [.. (design.Bench.Transient?.Signals ?? []).Where(signal => signal.Waveform is not null)],
        design.Bench.Transient?.From ?? StartPoint.Rest);

    /// <summary>Null when the supply keeps its direct value.</summary>
    public Signal? SignalOf(Supply supply) =>
        SignalOf(supply.Kind == SupplyKind.Voltage ? ExcitationKind.Voltage : ExcitationKind.Current, supply.Name);

    /// <summary>Null when the source keeps its direct current.</summary>
    public Signal? SignalOf(CurrentSource source) => SignalOf(ExcitationKind.Current, source.Name);

    /// <summary>The circuit as it is at one moment: every source has the value that it has then.</summary>
    public Circuit At(double seconds) => Circuit.WithSources(
        supply => SignalOf(supply)?.ValueAt(seconds, supply.Value, Start) ?? supply.Value,
        source => SignalOf(source)?.ValueAt(seconds, source.Amps, Start) ?? source.Amps);

    /// <summary>After how long all signals start again together, in s.</summary>
    /// <param name="stop">The end of a measurement.</param>
    /// <returns>Null when that does not fit in it twice after they began, or when one of them never starts again.</returns>
    public double? CycleIn(double stop)
    {
        if (Signals.IsEmpty)
        {
            // Nothing changes, so any time will do.
            return stop / 2;
        }

        if (Signals.Any(signal => signal.Waveform!.Cycle is null))
        {
            return null;
        }

        return CycleWithin((stop - Delay) / 2 * (1 + Rounding));
    }

    /// <summary>When the last signal begins, in s.</summary>
    public double Delay => Signals.Select(signal => signal.Waveform!.Delay).DefaultIfEmpty(0).Max();

    /// <summary>How often the signals repeat that do, each once and from low to high, in Hz.</summary>
    public IReadOnlyList<double> Frequencies
    {
        get
        {
            List<double> frequencies = [];
            foreach (var hertz in Signals.Select(signal => 1 / signal.Waveform!.Cycle).OfType<double>().Order())
            {
                if (frequencies.Count == 0 || hertz > frequencies[^1] * (1 + Rounding))
                {
                    frequencies.Add(hertz);
                }
            }

            return frequencies;
        }
    }

    /// <summary>After how long all signals that repeat start again together, in s. Null when that is longer.</summary>
    /// <param name="most">In s.</param>
    public double? CycleWithin(double most)
    {
        var cycles = Signals.Select(signal => signal.Waveform!.Cycle).OfType<double>().ToList();
        if (cycles.Count == 0)
        {
            return null;
        }

        var longest = cycles.Max();
        for (var cycle = longest; cycle <= most; cycle += longest)
        {
            if (cycles.TrueForAll(other => Math.Abs((cycle / other) - Math.Round(cycle / other)) <= Rounding * (cycle / other)))
            {
                return cycle;
            }
        }

        return null;
    }

    private Signal? SignalOf(ExcitationKind kind, string subject)
    {
        foreach (var signal in Signals)
        {
            if (signal.Kind == kind && signal.Subject == subject)
            {
                return signal;
            }
        }

        return null;
    }
}
