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

    /// <summary>Null when the source keeps its direct voltage.</summary>
    public Signal? SignalOf(VoltageSource source) => SignalOf(ExcitationKind.Voltage, source.Net);

    /// <summary>Null when the source keeps its direct current.</summary>
    public Signal? SignalOf(CurrentSource source) => SignalOf(ExcitationKind.Current, source.Name);

    /// <summary>The circuit as it is at one moment: every source has the value that it has then.</summary>
    public Circuit At(double seconds) => Circuit.WithSources(
        source => SignalOf(source)?.ValueAt(seconds, source.Volts, Start) ?? source.Volts,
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

        var cycles = Signals.Select(signal => signal.Waveform!.Cycle).ToList();
        if (cycles.Contains(null))
        {
            return null;
        }

        var (longest, room) = (cycles.Max()!.Value, (stop - Signals.Max(signal => signal.Waveform!.Delay)) / 2 * (1 + Rounding));
        for (var cycle = longest; cycle <= room; cycle += longest)
        {
            if (cycles.TrueForAll(other => Math.Abs((cycle / other!.Value) - Math.Round(cycle / other.Value)) <= Rounding * (cycle / other.Value)))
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
