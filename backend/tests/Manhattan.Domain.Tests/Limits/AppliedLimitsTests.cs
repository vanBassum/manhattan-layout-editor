using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;

namespace Manhattan.Domain.Tests.Limits;

/// <summary>Which limits count for a part. With a doubt none do.</summary>
public sealed class AppliedLimitsTests
{
    private static readonly Design Transistor = Design.Empty.AddPart(new("Q5", "npn-ecb") { Value = "bd139", Footprint = "TO-126" });

    private static LimitSet Set(string name, string? value, string? manufacturer, params string[] packages) => new(
        name, value, manufacturer, packages, new("Datasheet", null), [new(LimitKind.CollectorCurrent, 1.5)]);

    private static Design With(Design design, params LimitSet[] sets) =>
        sets.Aggregate(design, (design, set) => design.SetLimits(set.Name, set));

    private static AppliedLimits Of(Design design, string part = "Q5") => design.LimitsOf(design.Parts[part]);

    [Fact]
    public void A_part_gets_the_limits_for_its_value_and_package_and_it_says_what_was_assumed()
    {
        var applied = Of(With(Transistor, Set("BD139", "BD139", "onsemi", "TO-126")));

        Assert.Equal("BD139", applied.Set?.Name);
        Assert.False(applied.IsChosen);
        Assert.Equal("That Q5 is made by onsemi is not known.", applied.Assumption);
        Assert.Null(applied.Warning);
    }

    [Fact]
    public void In_another_package_it_gets_none_and_a_warning()
    {
        var design = With(Transistor, Set("BD139", "BD139", "onsemi", "TO-126")).SetFootprint(["Q5"], "TO-92");

        var applied = Of(design);

        Assert.Null(applied.Set);
        Assert.Equal(
            "Q5 is a bd139 in TO-92, and its limits are for TO-126. Correct its footprint, or choose its limits.", applied.Warning);
    }

    [Fact]
    public void Off_the_board_its_package_is_not_known()
    {
        var applied = Of(With(Transistor, Set("BD139", "BD139", "onsemi", "TO-126")).KeepOffBoard(["Q5"]));

        Assert.Null(applied.Set);
        Assert.Contains("its package is not known", applied.Warning, StringComparison.Ordinal);
    }

    [Fact]
    public void Without_a_footprint_its_package_is_still_to_be_chosen()
    {
        var withoutFootprint = Design.Empty.AddPart(new("Q5", "npn-ecb") { Value = "BD139" });

        var applied = Of(With(withoutFootprint, Set("BD139", "BD139", "onsemi", "TO-126")));

        Assert.Null(applied.Set);
        Assert.Contains("Choose its footprint", applied.Warning, StringComparison.Ordinal);
    }

    [Fact]
    public void With_two_makers_somebody_has_to_choose()
    {
        var design = With(Transistor, Set("BD139 onsemi", "BD139", "onsemi", "TO-126"), Set("BD139 ST", "BD139", "ST", "TO-126"));

        Assert.Null(Of(design).Set);
        Assert.Contains("BD139 onsemi of onsemi and BD139 ST of ST", Of(design).Warning, StringComparison.Ordinal);

        var chosen = Of(design.UseLimits(["Q5"], "BD139 ST"));
        Assert.Equal(("BD139 ST", true, null, null), (chosen.Set?.Name, chosen.IsChosen, chosen.Assumption, chosen.Warning));
    }

    [Fact]
    public void Chosen_limits_count_also_when_they_look_like_those_of_another_part()
    {
        var design = With(Transistor, Set("BD140", "BD140", "onsemi", "TO-126"), Set("Small", null, null, "SOT-23"));

        Assert.Equal("Q5 is a bd139, and has the limits of a BD140.", Of(design.UseLimits(["Q5"], "BD140")).Warning);
        Assert.Equal("Q5 is in TO-126, and has limits for SOT-23.", Of(design.UseLimits(["Q5"], "Small")).Warning);
        Assert.NotNull(Of(design.UseLimits(["Q5"], "Small")).Set);
    }

    [Fact]
    public void Limits_of_another_kind_of_part_say_so()
    {
        var design = With(Transistor, Set("BD139", null, null)).AddPart(new("R1", "resistor") { Value = "10k" }).UseLimits(["R1"], "BD139");

        Assert.Equal("There is nothing in \"BD139\" that limits a Resistor, which R1 is.", Of(design, "R1").Warning);
        Assert.Empty(Of(design, "R1").For(design.Parts["R1"]));
    }

    [Fact]
    public void A_choice_stays_with_its_part_also_when_those_limits_go()
    {
        var design = With(Transistor, Set("Mine", null, null)).UseLimits(["Q5"], "Mine").RenamePart("Q5", "Q6").SetValue("Q6", "TIP41");
        Assert.Equal("Mine", Of(design, "Q6").Set?.Name);

        var without = Of(design.SetLimits("mine", null), "Q6");
        Assert.Null(without.Set);
        Assert.Equal("Q6 has the limits \"Mine\", and there are none with that name.", without.Warning);
    }

    [Fact]
    public void Without_limits_for_its_value_there_is_nothing_to_doubt() =>
        Assert.Equal(new AppliedLimits(null, false), Of(Transistor));

    [Fact]
    public void What_is_for_a_value_by_itself_needs_a_maker_and_a_package()
    {
        Assert.Throws<DomainException>(() => Set("BD139", "BD139", null, "TO-126"));
        Assert.Throws<DomainException>(() => Set("BD139", "BD139", "onsemi"));
        Assert.Throws<DomainException>(() => new LimitSource(" ", null));
        Assert.Throws<DomainException>(() => new LimitSource("Datasheet", "javascript:alert(1)"));
    }

    [Fact]
    public void What_is_ideal_has_no_limits() => Assert.Throws<DomainException>(() =>
        Design.Empty.AddPart(new("I1", "current-source")).UseLimits(["I1"], "Mine"));
}
