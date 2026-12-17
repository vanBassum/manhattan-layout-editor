using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;

namespace Manhattan.Application.Limits;

/// <summary>What the parts of a design can take, and for which parts that is not known.</summary>
public sealed record LimitsView(
    int Version,
    IReadOnlyList<NamedLimitSet> Sets,
    [property: Description("Every part that can have limits.")] IReadOnlyList<PartLimits> Parts)
{
    internal static LimitsView Of(int version, Design design) => new(
        version,
        [.. design.LimitSets.Values.Select(set => new NamedLimitSet(set.Name, LimitSetData.Of(set)))],
        [.. design.Parts.Values.Where(part => LimitKinds.Of(part.Definition).Count > 0).Select(part => PartLimits.Of(design, part))]);
}

public sealed record NamedLimitSet(string Name, LimitSetData Set);

public sealed record PartLimits(
    string Reference,
    string Value,
    [property: Description("Null when it is not on the board.")] string? Package,
    [property: Description("The set that counts for it. Null when there is none, or when there is a doubt: then look at the warning.")] string? Set,
    [property: Description("The set that was chosen for it, whether that exists or not. Null leaves it to its value and package.")] string? Chosen,
    [property: Description("What was taken for granted to find the set.")] string? Assumption,
    [property: Description("What is wrong or in doubt, and what can be done about it.")] string? Warning,
    [property: Description("The limits that it can have, in the order in which they are shown.")] IReadOnlyList<LimitKind> Kinds,
    [property: Description("Those of them that are not known, so nothing is checked for them.")] IReadOnlyList<LimitKind> NotSet)
{
    internal static PartLimits Of(Design design, Part part)
    {
        var applied = design.LimitsOf(part);
        var kinds = LimitKinds.Of(part.Definition);
        return new(
            part.Reference,
            part.Value,
            part.BoardPlacement?.Footprint.Name,
            applied.Set?.Name,
            part.ChosenLimits,
            applied.Assumption,
            applied.Warning,
            kinds,
            [.. kinds.Except(applied.For(part).Select(limit => limit.Kind))]);
    }
}
