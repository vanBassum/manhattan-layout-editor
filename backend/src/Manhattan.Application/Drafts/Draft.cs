using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Drafts;

/// <summary>
/// A version with the changes on it that nobody saved yet. What somebody else did to the same setting is never hidden by
/// a change: such a change is left out until somebody chooses.
/// </summary>
/// <param name="Design">The version with every change that can be saved.</param>
/// <param name="Edits">Those changes.</param>
/// <param name="Review">How each change stands, in the order they were given.</param>
internal sealed record Draft(
    Project Project, ProjectVersion Version, Design Design, IReadOnlyList<CircuitEdit> Edits, IReadOnlyList<ReviewedChange> Review)
{
    /// <param name="version">Left out: the current one.</param>
    public static async Task<Draft> LoadAsync(
        IProjectRepository projects, Guid id, int? version, IReadOnlyList<DraftChange> changes, CancellationToken cancellationToken)
    {
        if (changes.Any(change => change is null))
        {
            throw new DomainException("One of the changes is null. Leave it out, or say what to do.");
        }

        var (project, saved) = await projects.LoadAsync(id, version, cancellationToken);
        var before = new Dictionary<int, Design> { [saved.Number] = saved.Design };
        var (design, edits, review) = (saved.Design, new List<CircuitEdit>(), new List<ReviewedChange>());
        foreach (var (edit, madeOn) in changes)
        {
            if (!before.TryGetValue(madeOn, out var start))
            {
                start = before[madeOn] = (await projects.GetVersionAsync(project, madeOn, cancellationToken)).Design;
            }

            var (reviewed, changed) = ReviewOf(edit, start, saved.Design, design);
            review.Add(reviewed);
            if (reviewed.State == ChangeState.Unsaved)
            {
                design = changed;
                edits.Add(edit);
            }
        }

        return new(project, saved, design, edits, review);
    }

    /// <param name="design">What is saved with the changes before this one: one can make room for the next.</param>
    /// <returns>How it stands, and the design with it when it can be saved.</returns>
    private static (ReviewedChange Review, Design Changed) ReviewOf(CircuitEdit edit, Design start, Design saved, Design design)
    {
        try
        {
            var (wanted, now) = (edit.Setting, edit.SettingIn(saved));
            if (wanted == now)
            {
                return (new(ChangeState.Same, null, null), design);
            }

            var changed = edit.Apply(design);
            return edit.SettingIn(start) == now
                ? (new(ChangeState.Unsaved, null, null), changed)
                : (new(ChangeState.Conflict, now?.Text ?? "", null), design);
        }
        catch (DomainException problem)
        {
            return (new(ChangeState.Impossible, null, problem.Message), design);
        }
    }
}
