using System.Collections.Immutable;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Simulation;

/// <summary>A circuit with what its sources do from t = 0.</summary>
/// <param name="Signals">Only those that do something. All other sources keep their direct value.</param>
public sealed record DrivenCircuit(Circuit Circuit, ImmutableArray<Signal> Signals, StartPoint Start)
{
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
