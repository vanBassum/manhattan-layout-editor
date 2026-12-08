using System.Text.Json.Serialization;
using Manhattan.Domain.Model;
using Manhattan.Domain.View;

namespace Manhattan.Domain.Interaction;

/// <summary>
/// What a drag moves, as the client names it when the drag begins (main plan §4.2). The server holds the
/// document the drag started from, so a spec names things by ref, net and index instead of carrying
/// them, unlike the editor's LayoutDrag and SchematicDrag. Every preview and the commit are
/// f(base document, spec, total pointer delta).
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(BoundaryDragSpec), "boundary")]
[JsonDerivedType(typeof(IslandDragSpec), "island")]
[JsonDerivedType(typeof(ResizeDragSpec), "resize")]
[JsonDerivedType(typeof(LeadDragSpec), "lead")]
[JsonDerivedType(typeof(PartDragSpec), "part")]
[JsonDerivedType(typeof(GroupDragSpec), "group")]
[JsonDerivedType(typeof(SchematicDragSpec), "schematic")]
public abstract record DragSpec;

/// <summary>A drag that edits the PCB layout (the editor's LayoutDrag).</summary>
public abstract record LayoutDragSpec : DragSpec;

/// <summary>
/// An island outline edge, moving the copper on both sides. It lines up with other edges within
/// <paramref name="AlignTolerance"/> (mm) before it snaps to the grid.
/// </summary>
public sealed record BoundaryDragSpec(Axis Axis, double At, double From, double To, double AlignTolerance) : LayoutDragSpec;

/// <summary>All rectangles of the island on <paramref name="Net"/>.</summary>
public sealed record IslandDragSpec(string Net) : LayoutDragSpec;

/// <summary>One rectangle of an island, whose dragged sides move as boundaries.</summary>
public sealed record ResizeDragSpec(string Net, int RectIndex, IReadOnlyList<RectSide> Sides) : LayoutDragSpec;

/// <summary>The free end of one lead.</summary>
public sealed record LeadDragSpec(string Ref, string Pin) : LayoutDragSpec;

/// <param name="WithLeads">The leads' ends move along; otherwise they stay put and the leads bend.</param>
public sealed record PartDragSpec(string Ref, bool WithLeads) : LayoutDragSpec;

/// <summary>The parts and islands of a multi-selection.</summary>
public sealed record GroupDragSpec(IReadOnlyList<string> Refs, IReadOnlyList<string> Nets, bool WithLeads) : LayoutDragSpec;

/// <summary>
/// A selection in the schematic (the editor's SchematicDrag). Dragging one wire on its own only shifts it
/// sideways: that axis lock follows from the selection.
/// </summary>
/// <param name="KeepConnections">
/// True: wiring outside the selection keeps every connection and stretches. False (Shift): connections
/// across the selection's edge break.
/// </param>
public sealed record SchematicDragSpec(Selection Moving, bool KeepConnections) : DragSpec;

[JsonConverter(typeof(JsonStringEnumConverter<RectSide>))]
public enum RectSide
{
    [JsonStringEnumMemberName("left")] Left,
    [JsonStringEnumMemberName("right")] Right,
    [JsonStringEnumMemberName("top")] Top,
    [JsonStringEnumMemberName("bottom")] Bottom,
}
