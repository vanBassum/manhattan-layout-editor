using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Projects;

/// <summary>A design as it was after one change.</summary>
public sealed class ProjectVersion
{
    public const int MaxSummaryLength = 200;

    public Guid ProjectId { get; }

    /// <summary>Counts up from 1 within the project.</summary>
    public int Number { get; }

    /// <summary>The version it was made from; null for the first.</summary>
    public int? Parent { get; }

    public Design Design { get; }

    /// <summary>What changed, in one line.</summary>
    public string Summary { get; }

    public DateTimeOffset CreatedAt { get; }

    internal ProjectVersion(
        Guid projectId, int number, int? parent, Design design, string? summary, DateTimeOffset createdAt)
    {
        var line = summary?.Trim() ?? "";
        if (line.Length is 0 or > MaxSummaryLength)
        {
            throw new DomainException(
                $"A change needs a summary of 1 to {MaxSummaryLength} characters that says what it does; this one has {line.Length}.");
        }

        (ProjectId, Number, Parent, Design, Summary, CreatedAt) = (projectId, number, parent, design, line, createdAt);
    }
}
