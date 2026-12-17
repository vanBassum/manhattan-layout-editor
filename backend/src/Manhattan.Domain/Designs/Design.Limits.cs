using Manhattan.Domain.Limits;

namespace Manhattan.Domain.Designs;

public sealed partial record Design
{
    /// <param name="set">Null takes those with this name away. Parts that had them chosen then have none, and say so.</param>
    public Design SetLimits(string name, LimitSet? set)
    {
        name = name.Trim();
        if (set is null)
        {
            return LimitSets.ContainsKey(name)
                ? this with { LimitSets = LimitSets.Remove(name) }
                : throw new DomainException($"There are no limits called \"{name}\".");
        }

        // Removed first, as the new name can differ in case.
        return this with { LimitSets = LimitSets.Remove(set.Name).Add(set.Name, set) };
    }

    /// <summary>Says which limits parts have.</summary>
    /// <param name="name">Those do not have to be there yet. Null leaves it to the value and the package of each part.</param>
    public Design UseLimits(IEnumerable<string> references, string? name)
    {
        name = string.IsNullOrWhiteSpace(name) ? null : name.Trim();
        return references.Select(Part).Aggregate(this, (design, part) => LimitKinds.Of(part.Definition).Count > 0 || name is null
            ? design.With(part with { ChosenLimits = name })
            : throw new DomainException($"{part.Reference} is a {part.Definition.Name}, and that has no limits."));
    }

    public AppliedLimits LimitsOf(Part part) => AppliedLimits.Of(part, LimitSets);
}
