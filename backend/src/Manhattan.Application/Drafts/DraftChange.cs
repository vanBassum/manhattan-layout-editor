using System.ComponentModel;
using Manhattan.Application.Edits;

namespace Manhattan.Application.Drafts;

/// <summary>A change that somebody made and did not save yet. It is kept by who made it; here it is only looked at.</summary>
/// <param name="MadeOn">The version that was on the screen. A change by somebody else since then shows by comparing with it.</param>
public sealed record DraftChange(CircuitEdit Edit, int MadeOn);

/// <summary>How a change stands against the version it would be saved on.</summary>
/// <param name="Saved">What is saved now for the same setting, when that is something else than what the change was made on.</param>
/// <param name="Problem">Why it is impossible.</param>
public sealed record ReviewedChange(ChangeState State, string? Saved, string? Problem);

public enum ChangeState
{
    [Description("It can be saved, and is in what is drawn and measured.")]
    Unsaved,

    [Description("It already is what is saved.")]
    Same,

    [Description("Somebody else changed the same setting. Somebody has to choose.")]
    Conflict,

    [Description("The design does not allow it, or not any more.")]
    Impossible,
}
