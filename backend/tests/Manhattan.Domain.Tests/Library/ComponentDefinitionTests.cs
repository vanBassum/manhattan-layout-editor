using Manhattan.Domain.Library;

namespace Manhattan.Domain.Tests.Library;

public sealed class ComponentDefinitionTests
{
    private static readonly ComponentDefinition Resistor = BuiltInLibrary.Find("resistor")!;

    [Fact]
    public void Needs_the_same_pins_in_its_symbol_and_footprints()
    {
        Assert.Contains("symbol", Error(() => new("x", "X", [new("1"), new("3")], Resistor.Symbol, [])), StringComparison.Ordinal);
        Assert.Contains("no pin 3", Error(() =>
            new("x", "X", [new("1"), new("2"), new("3")], BuiltInLibrary.Find("trimmer")!.Symbol, Resistor.Footprints)),
            StringComparison.Ordinal);
    }

    [Fact]
    public void Needs_a_usable_id_and_pins()
    {
        Assert.Contains("id", Error(() => new("LM 1875", "X", Resistor.Pins, Resistor.Symbol, [])), StringComparison.Ordinal);
        Assert.Contains("pins", Error(() => new("x", "X", [], Resistor.Symbol, [])), StringComparison.Ordinal);
        Assert.Contains("twice", Error(() => new("x", "X", [new("1"), new("1")], Resistor.Symbol, [])), StringComparison.Ordinal);
    }

    [Fact]
    public void Names_the_footprints_it_has_when_asked_for_another() =>
        Assert.Contains("0805", Assert.Throws<DomainException>(() => Resistor.Footprint("TO-3")).Message, StringComparison.Ordinal);

    private static string Error(Func<ComponentDefinition> create) => Assert.Throws<DomainException>(create).Message;
}
