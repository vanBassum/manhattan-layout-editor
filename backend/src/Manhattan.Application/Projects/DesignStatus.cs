using System.ComponentModel;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

/// <summary>Where a project is after a change, and what is still wrong with its design.</summary>
public sealed record DesignStatus(
    Guid ProjectId,
    string Project,
    [property: Description("The current version. The next change has to name it.")] int Version,
    [property: Description("What the change that made this version did.")] string Summary,
    [property: Description("What is probably not meant in the schematic.")] IReadOnlyList<string> SchematicProblems,
    [property: Description("What would keep the board from working.")] IReadOnlyList<string> BoardProblems,
    [property: Description("The pins that the schematic connects otherwise than the board, until the edit update_board.")]
    IReadOnlyList<string> PinsToUpdate)
{
    internal static DesignStatus Of(Project project, ProjectVersion version) => Of(project, version, version.Design);

    /// <param name="design">The version, or what it would be with changes that are not saved yet.</param>
    internal static DesignStatus Of(Project project, ProjectVersion version, Design design) => new(
        project.Id,
        project.Name.Value,
        version.Number,
        version.Summary,
        [.. design.CheckSchematic().Select(problem => problem.Message)],
        [.. design.AnalyzeBoard().Problems.Select(problem => problem.Message)],
        [.. design.PinsToUpdate().Select(pin => pin.ToString())]);
}
