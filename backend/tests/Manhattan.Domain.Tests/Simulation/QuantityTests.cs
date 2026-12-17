using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class QuantityTests
{
    [Theory]
    [InlineData("80", "Ω", 80)]
    [InlineData("4k7", "Ω", 4700)]
    [InlineData("2R2", "Ω", 2.2)]
    [InlineData("0.47Ω", "Ω", 0.47)]
    [InlineData("4,7 kΩ", "Ω", 4700)]
    [InlineData("1M", "Ω", 1e6)]
    [InlineData("10 ohm", "Ω", 10)]
    [InlineData("80 \u2126", "Ω", 80)] // the sign for ohm looks like the letter and is another one
    [InlineData("1.1234567890123456", "Ω", 1.1234567890123456)]
    [InlineData("2.2uF", "F", 2.2e-6)]
    [InlineData("100n", "F", 100e-9)]
    [InlineData("1906.89uA", "A", 1906.89e-6)]
    [InlineData("1 mA", "A", 1e-3)]
    public void Reads_what_is_written_on_a_part(string text, string unit, double value) =>
        Assert.Equal(value, Quantity.Parse(text, unit));

    [Theory]
    [InlineData("", "Ω")]
    [InlineData("10uF", "Ω")]
    [InlineData("2R2", "F")]
    [InlineData("4.7k5", "Ω")]
    [InlineData("100n 50V", "F")]
    [InlineData("-5", "Ω")]
    [InlineData("1e3", "Ω")]
    public void Does_not_guess(string text, string unit) => Assert.Null(Quantity.Parse(text, unit));
}
