using Manhattan.Domain.Model;

namespace Manhattan.Domain.View;

/// <summary>
/// How one <see cref="ProjectView"/> became the next (main plan §4.3): per category the items that are new
/// or changed and the ids that are gone, plus the whole new problem list.
/// </summary>
/// <param name="Settings">The new settings, when they changed.</param>
/// <param name="Nets">The new net list, when it changed.</param>
public sealed record ViewDelta(
    int Revision,
    ViewChanges<PartView> Parts,
    ViewChanges<IslandView> Islands,
    ViewChanges<SymbolView> Symbols,
    ViewChanges<WireView> Wires,
    ViewChanges<LabelView> Labels,
    ViewChanges<JunctionView> Junctions,
    ViewChanges<HandleView> Handles,
    ProblemList Problems,
    Settings? Settings = null,
    IReadOnlyList<NetView>? Nets = null);

/// <param name="Remove">The ids of the items that are gone.</param>
public sealed record ViewChanges<T>(IReadOnlyList<T> Upsert, IReadOnlyList<string> Remove);
