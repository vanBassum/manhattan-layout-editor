using System.Collections.Immutable;
using System.Text.RegularExpressions;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Projects;

/// <summary>
/// The voltages between nets and ground that a bench has before format 13, as supplies. A supply is called after its net,
/// and everything that named the net is of the supply then.
/// </summary>
internal sealed class StoredSources
{
    private readonly IReadOnlyDictionary<string, double> _sources;
    private readonly Dictionary<string, string> _names = [];

    /// <param name="sources">In volts, by net.</param>
    /// <param name="parts">The references of all parts.</param>
    public StoredSources(IReadOnlyDictionary<string, double> sources, Bench bench, IReadOnlySet<string> parts)
    {
        _sources = sources;
        var taken = parts.Concat(bench.InstrumentNames).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var net in sources.Keys)
        {
            var name = Enumerable.Range(1, int.MaxValue).Select(k => k == 1 ? net : $"{net} {k}").First(taken.Add);
            _names[net] = name;
        }
    }

    public Bench AddTo(
        Bench bench, StoredAc? ac, ImmutableArray<AcChannel>? acChannels, StoredTransient? transient, ImmutableArray<Channel>? transientChannels)
    {
        bench = _sources.Aggregate(bench, (bench, source) =>
            bench.WithSupply(new(_names[source.Key], SupplyKind.Voltage, source.Value, source.Key, Circuit.Ground)));
        foreach (var pair in new[] { ac?.Traces, transient?.Traces }.OfType<StoredAxis>().Where(IsPair))
        {
            var opposite = bench.Supplies[_names[pair.Opposite!]];
            bench = bench.WithSupply(opposite with { Formula = $"-{_names[pair.Subject!]}.Voltage" });
        }

        return bench
            .WithAc(ac is null
                ? null
                : (ac with { Excitation = ac.Excitation is { } excitation ? excitation with { Subject = NameOf(excitation.Kind, excitation.Subject) } : null, Traces = AxisOf(ac.Traces) }).ToAc())
            .WithAcChannels(acChannels?.Select(channel => channel with
            {
                Reading = ReadingOf(channel.Reading),
                Reference = channel.Reference is { } reference ? ReadingOf(reference) : null,
            }).ToList())
            .WithTransient(transient is null
                ? null
                : (transient with
                {
                    Signals = [.. transient.Signals.Select(signal => signal with { Subject = NameOf(signal.Kind, signal.Subject) })],
                    Traces = AxisOf(transient.Traces, transient.Signals),
                }).ToTransient())
            .WithTransientChannels(transientChannels?.Select(channel => channel with { Reading = ReadingOf(channel.Reading) }).ToList());
    }

    /// <summary>Whether the two can follow each other, as they already are each other's opposite.</summary>
    private bool IsPair(StoredAxis axis) => axis.Kind == StoredAxis.OldPair
        && _sources.TryGetValue(axis.Subject!, out var volts) && _sources.TryGetValue(axis.Opposite!, out var opposite) && volts == -opposite;

    /// <returns>Null for one that changes a voltage where there is no supply: there is nothing to set then.</returns>
    private StoredAxis? AxisOf(StoredAxis? axis, ImmutableArray<Signal>? signals = null) => axis switch
    {
        { Kind: StoredAxis.OldPair } => IsPair(axis) ? axis with { Kind = "voltage", Subject = _names[axis.Subject!], Opposite = null } : null,
        { Kind: "voltage" } => _names.TryGetValue(axis.Subject!, out var name) ? axis with { Subject = name } : null,

        // It does not say whether it is of a net or of a part. The signal that it changes does.
        { Subject: { } subject } when signals?.FirstOrDefault(signal => signal.Subject == subject) is { } signal =>
            axis with { Subject = NameOf(signal.Kind, subject) },
        _ => axis,
    };

    private string NameOf(ExcitationKind kind, string subject) =>
        kind == ExcitationKind.Voltage ? _names.GetValueOrDefault(subject, subject) : subject;

    /// <summary>What a source delivers was I(net), and is V1.Current. The voltage of the net is still the net.</summary>
    private string ReadingOf(string reading) => Regex.Match(reading, @"^([IP])\((.+)\)$") is { Success: true } match
        && _names.TryGetValue(match.Groups[2].Value, out var name)
            ? $"{name}.{(match.Groups[1].Value == "I" ? "Current" : "Power")}"
            : reading;
}
