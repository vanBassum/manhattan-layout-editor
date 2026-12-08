using System.Text.Json.Serialization;
using Manhattan.Domain.Commands;
using Manhattan.Domain.Interaction;
using Manhattan.Domain.Model;
using Manhattan.Domain.View;

namespace Manhattan.Api.Interaction;

/// <summary>
/// The editor hub at /api/hubs/editor (main plan §4.2): what the client calls. The client sends at most one
/// UpdateDrag at a time; the server drops an update whose seq is below the last one it handled.
/// </summary>
public interface IEditorHub
{
    /// <summary>Joins the project's group, so ProjectChanged arrives, and gives the head's view.</summary>
    Task<ProjectView> OpenProject(Guid projectId);

    /// <returns>The drag's id.</returns>
    Task<string> BeginDrag(Guid projectId, int baseRevision, DragSpec spec);

    /// <param name="rawDelta">The pointer's total movement since the drag began, in mm, before snapping.</param>
    Task UpdateDrag(string dragId, int seq, Point rawDelta, DragModifiers modifiers);

    /// <summary>
    /// Makes one revision. When baseRevision is no longer the head, the spec is applied to the head with the
    /// same delta; when that fails, the call fails with revision-conflict.
    /// </summary>
    Task<CommandResult> CommitDrag(string dragId, int seq, Point rawDelta);

    Task CancelDrag(string dragId);

    /// <summary>What a marquee selects, decided on the server when the pointer goes up.</summary>
    Task<SelectInRectResult> SelectInRect(Guid projectId, int revision, SelectionArea area, Rect rect);
}

/// <summary>What the hub sends to the client.</summary>
public interface IEditorHubClient
{
    Task DragPreview(DragPreviewMessage preview);

    /// <summary>A new head made elsewhere: MCP, another tab, undo.</summary>
    Task ProjectChanged(ProjectChangedMessage change);
}

public sealed record DragModifiers(bool Shift, bool Ctrl, bool Alt);

/// <param name="Guide">The edge a boundary drag lined up with, to draw while it holds.</param>
/// <param name="AppliedDelta">The delta after snapping and aligning, for the client's ghost.</param>
public sealed record DragPreviewMessage(string DragId, int Seq, ViewDelta View, Point AppliedDelta, Segment? Guide = null);

/// <param name="Source">What made the revision: ui, mcp, import, undo, redo, restore or migration.</param>
public sealed record ProjectChangedMessage(Guid ProjectId, int Revision, string Source, ViewDelta View);

[JsonConverter(typeof(JsonStringEnumConverter<SelectionArea>))]
public enum SelectionArea
{
    [JsonStringEnumMemberName("pcb")] Pcb,
    [JsonStringEnumMemberName("schematic")] Schematic,
}

/// <summary>The marquee's selection, in the shape of the editor's multi-selection.</summary>
public sealed record SelectInRectResult(IReadOnlyList<string> Refs, IReadOnlyList<string> Nets, WiringSelection Wiring);
