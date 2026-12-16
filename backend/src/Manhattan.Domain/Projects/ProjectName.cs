namespace Manhattan.Domain.Projects;

/// <summary>The name of a project: not empty, without spaces around it, and short enough to show in a list.</summary>
public sealed record ProjectName
{
    public const int MaxLength = 100;

    public string Value { get; }

    private ProjectName(string value) => Value = value;

    public static ProjectName Parse(string? text)
    {
        var value = text?.Trim() ?? "";
        if (value.Length == 0)
        {
            throw new DomainException("A project needs a name.");
        }

        if (value.Length > MaxLength)
        {
            throw new DomainException($"A project name has at most {MaxLength} characters; this one has {value.Length}.");
        }

        return new ProjectName(value);
    }

    public override string ToString() => Value;
}
