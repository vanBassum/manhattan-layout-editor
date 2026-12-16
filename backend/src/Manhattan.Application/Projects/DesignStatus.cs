using System.ComponentModel;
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
    internal static DesignStatus Of(Project project, ProjectVersion version) => new(
        project.Id,
        project.Name.Value,
        version.Number,
        version.Summary,
        [.. version.Design.CheckSchematic().Select(problem => problem.Message)],
        [.. version.Design.AnalyzeBoard().Problems.Select(problem => problem.Message)],
        [.. version.Design.PinsToUpdate().Select(pin => pin.ToString())]);
}
