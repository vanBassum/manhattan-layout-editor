using System.Collections.Immutable;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Limits;

/// <summary>
/// Which limits count for a part: those somebody chose, or else those for its value. The second only when there is one set
/// for that value in the package of the part. With any doubt none count, and it says why.
/// </summary>
/// <param name="Set">Null when none count.</param>
/// <param name="IsChosen">Whether somebody chose for this part.</param>
/// <param name="Assumption">What was taken for granted to find them.</param>
/// <param name="Warning">What is wrong or in doubt, and what can be done about it.</param>
public sealed record AppliedLimits(LimitSet? Set, bool IsChosen, string? Assumption = null, string? Warning = null)
{
    /// <summary>Those of the set that this part can have.</summary>
    public IEnumerable<Limit> For(Part part) => Set is null ? [] : Set.Limits.Where(limit => LimitKinds.Of(part.Definition).Contains(limit.Kind));

    internal static AppliedLimits Of(Part part, ImmutableSortedDictionary<string, LimitSet> sets)
    {
        var name = part.Reference;
        var package = part.BoardPlacement?.Footprint.Name;
        if (part.ChosenLimits is { } chosen)
        {
            return !sets.TryGetValue(chosen, out var set)
                ? new(null, true, Warning: $"{name} has the limits \"{chosen}\", and there are none with that name.")
                : new(set, true, Warning: WhatDiffers(part, set, package));
        }

        var found = part.Value.Length == 0
            ? []
            : sets.Values.Where(set => part.Value.Equals(set.Value, StringComparison.OrdinalIgnoreCase)).ToList();
        if (found.Count == 0)
        {
            return new(null, false);
        }

        if (package is null)
        {
            return new(null, false, Warning: part.NeedsFootprint
                ? $"{name} has no footprint yet, so its package is not known. Choose its footprint, or its limits."
                : $"{name} is not on the board, so its package is not known. Choose its limits.");
        }

        var fitting = found.Where(set => set.IsFor(package)).ToList();
        return fitting.Count switch
        {
            0 => new(null, false, Warning:
                $"{name} is a {part.Value} in {package}, and its limits are for {string.Join(" and ", found.SelectMany(set => set.Packages).Distinct())}. "
                + "Correct its footprint, or choose its limits."),
            1 => new(fitting[0], false, Assumption: $"That {name} is made by {fitting[0].Manufacturer} is not known."),
            _ => new(null, false, Warning:
                $"There is more than one set of limits for a {part.Value} in {package}: {string.Join(" and ", fitting.Select(set => $"{set.Name} of {set.Manufacturer}"))}. Choose the one for {name}."),
        };
    }

    /// <summary>Somebody chose, so they count. That they look like those of another part is worth a look.</summary>
    private static string? WhatDiffers(Part part, LimitSet set, string? package)
    {
        if (!set.Limits.Any(limit => LimitKinds.Of(part.Definition).Contains(limit.Kind)))
        {
            return $"There is nothing in \"{set.Name}\" that limits a {part.Definition.Name}, which {part.Reference} is.";
        }

        if (set.Value is not null && !set.Value.Equals(part.Value, StringComparison.OrdinalIgnoreCase))
        {
            return $"{part.Reference} is a {part.Value}, and has the limits of a {set.Value}.";
        }

        return package is not null && !set.Packages.IsEmpty && !set.IsFor(package)
            ? $"{part.Reference} is in {package}, and has limits for {string.Join(" and ", set.Packages)}."
            : null;
    }
}
