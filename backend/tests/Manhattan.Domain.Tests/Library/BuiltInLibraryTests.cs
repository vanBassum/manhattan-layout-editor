using Manhattan.Domain.Library;

namespace Manhattan.Domain.Tests.Library;

public sealed class BuiltInLibraryTests
{
    [Fact]
    public void Has_a_transistor_for_every_pin_order()
    {
        var transistor = BuiltInLibrary.Find("pnp-ecb")!;

        Assert.Equal(["E", "C", "B"], transistor.Pins.Select(pin => pin.Name));
        // The emitter of a PNP is at the top, the base on the left.
        Assert.Equal(new(1, -2), transistor.Symbol.Pins.Single(pin => pin.Number == "1").End);
        Assert.Equal(new(-2, 0), transistor.Symbol.Pins.Single(pin => pin.Number == "3").End);
    }

    [Fact]
    public void Has_a_generic_component_for_any_number_of_pins()
    {
        Assert.Equal(["DIP-8", "Row-8"], BuiltInLibrary.Find("generic-8")!.Footprints.Select(footprint => footprint.Name));
        Assert.Equal(["Row-5"], BuiltInLibrary.Find("generic-5")!.Footprints.Select(footprint => footprint.Name));
        Assert.Null(BuiltInLibrary.Find("generic-0"));
        Assert.Null(BuiltInLibrary.Find("generic-1000"));
        Assert.Null(BuiltInLibrary.Find("flux-capacitor"));
    }

    [Fact]
    public void Numbers_a_dip_counter_clockwise_from_the_top_left()
    {
        var pins = BuiltInLibrary.Find("generic-8")!.Footprint("DIP-8").Pins;

        Assert.True(pins[0].Exit is { X: < 0, Y: < 0 });
        Assert.True(pins[3].Exit is { X: < 0, Y: > 0 });
        Assert.True(pins[4].Exit is { X: > 0, Y: > 0 });
        Assert.True(pins[7].Exit is { X: > 0, Y: < 0 });
    }
}
