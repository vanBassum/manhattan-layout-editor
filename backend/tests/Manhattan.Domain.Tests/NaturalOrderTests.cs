namespace Manhattan.Domain.Tests;

public sealed class NaturalOrderTests
{
    [Fact]
    public void Counts_numbers_as_numbers_whatever_the_case()
    {
        string[] texts = ["R10", "R2.10", "R2", "c2", "+5V", "R2.1", "C1", "R1"];

        Assert.Equal(["+5V", "C1", "c2", "R1", "R2", "R2.1", "R2.10", "R10"], texts.Order(NaturalOrder.Comparer));
    }

    [Theory]
    [InlineData("R1", "r1")]
    [InlineData("R1", "R01")]
    public void Only_the_same_text_is_equal(string a, string b)
    {
        Assert.Equal(0, NaturalOrder.Comparer.Compare(a, a));
        Assert.Equal(-Math.Sign(NaturalOrder.Comparer.Compare(b, a)), Math.Sign(NaturalOrder.Comparer.Compare(a, b)));
        Assert.NotEqual(0, NaturalOrder.Comparer.Compare(a, b));
    }
}
