using System.ComponentModel;
using System.Text.Json;
using Manhattan.Application.Limits;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;

namespace Manhattan.Application.Edits;

[Description("Says what a kind of part can take, from its datasheet, or takes that away. It changes nothing about the circuit: measurements only "
    + "tell which parts get too much.")]
public sealed record SetLimits : CircuitEdit
{
    [Description("What parts call it by, such as \"BD139\", \"BC546 SOT-23\" or \"Metal film 0.25 W\".")]
    public required string Name { get; init; }

    [Description("All of it: what is left out is gone. Null takes it away.")]
    public required LimitSetData? Set { get; init; }

    public override Design Apply(Design design) => design.SetLimits(Name, Set?.ToSet(Name));

    internal override Setting Setting => Of(Set?.ToSet(Name));

    internal override Setting SettingIn(Design design) => Of(design.LimitSets.GetValueOrDefault(Name.Trim()));

    private static Setting Of(LimitSet? set) => set is null
        ? new("no limits")
        : new($"{set.Limits.Length} limits, {set.Source.Title}", JsonSerializer.Serialize(LimitSetData.Of(set)));
}

[Description("Chooses which limits parts have. Needed for resistors and capacitors, and where get_limits has a warning.")]
public sealed record UseLimits : CircuitEdit
{
    public required IReadOnlyList<string> References { get; init; }

    [Description("The name of limits that set_limits made or will make. Null leaves it to the value and the package of each part.")]
    public required string? Limits { get; init; }

    public override Design Apply(Design design) => design.UseLimits(References, Limits);

    internal override Setting Setting => Of([string.IsNullOrWhiteSpace(Limits) ? null : Limits.Trim()]);

    internal override Setting? SettingIn(Design design) => References.All(design.Parts.ContainsKey)
        ? Of(References.Select(reference => design.Parts[reference].ChosenLimits))
        : null;

    private static Setting Of(IEnumerable<string?> names) => new(string.Join(", ", names.Distinct().Select(name => name ?? "by its value")));
}
