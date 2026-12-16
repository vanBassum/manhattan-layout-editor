using Manhattan.Domain.Projects;

namespace Manhattan.Domain.Tests.Projects;

public sealed class ProjectNameTests
{
    [Fact]
    public void Drops_the_spaces_around_a_name() =>
        Assert.Equal("Sziklai follower", ProjectName.Parse("  Sziklai follower ").Value);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Refuses_an_empty_name(string? text) =>
        Assert.Throws<DomainException>(() => ProjectName.Parse(text));

    [Fact]
    public void Refuses_a_name_that_is_too_long()
    {
        Assert.Equal(ProjectName.MaxLength, ProjectName.Parse(new string('a', ProjectName.MaxLength)).Value.Length);
        Assert.Throws<DomainException>(() => ProjectName.Parse(new string('a', ProjectName.MaxLength + 1)));
    }
}
