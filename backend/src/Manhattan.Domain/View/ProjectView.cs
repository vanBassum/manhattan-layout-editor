using System.Text.Json.Serialization;
using Manhattan.Domain.Model;

namespace Manhattan.Domain.View;

// What the frontend draws, worked out on the server (main plan §5.3). The client only formats it: a
// polygon becomes a path, nothing is computed. Coordinates are millimetres. Every item a delta can
// replace has an id that is stable within a revision. WP-0 fixes the shape; WP-V builds it.

/// <summary>The whole derived state of a project at one revision.</summary>
public sealed record ProjectView(
    int Revision,
    Settings Settings,
    IReadOnlyList<PartView> Parts,
    IReadOnlyList<IslandView> Islands,
    SchematicView Schematic,
    IReadOnlyList<NetView> Nets,
    ProblemList Problems,
    IReadOnlyList<HandleView> Handles);

/// <summary>A placed part on the board; its id is its ref.</summary>
/// <param name="Body">The outline of the body, in board coordinates.</param>
public sealed record PartView(
    string Ref,
    string Value,
    string Footprint,
    Placement Placement,
    IReadOnlyList<Point> Body,
    IReadOnlyList<PadView> Pads,
    IReadOnlyList<LeadView> Pins);

public sealed record PadView(string Number, Point At);

/// <param name="Anchor">Where the lead leaves the body.</param>
/// <param name="End">Where the lead is soldered.</param>
/// <param name="MissLine">From the end to the nearest copper of its net, when the lead is open.</param>
public sealed record LeadView(string Number, string Net, Point Anchor, Point End, LeadStatus Status, Segment? MissLine = null);

[JsonConverter(typeof(JsonStringEnumConverter<LeadStatus>))]
public enum LeadStatus
{
    [JsonStringEnumMemberName("ok")] Ok,
    [JsonStringEnumMemberName("open")] Open,
    [JsonStringEnumMemberName("short")] Short,
    [JsonStringEnumMemberName("unused")] Unused,
}

public sealed record Segment(Point A, Point B);

/// <summary>A net's copper; its id comes from its index, which edits keep (followBoundary, withTidyWires).</summary>
/// <param name="Outline">The outline of each connected piece.</param>
public sealed record IslandView(
    string Id,
    string Net,
    bool Plane,
    IReadOnlyList<Rect> Rects,
    IReadOnlyList<IReadOnlyList<Point>> Outline,
    IReadOnlyList<IslandEdgeView> Edges);

/// <summary>A straight piece of an island's outline that can be dragged along the other axis.</summary>
/// <param name="At">The edge's coordinate on <paramref name="Axis"/>.</param>
/// <param name="From">Where the edge starts on the other axis.</param>
/// <param name="To">Where the edge ends on the other axis.</param>
public sealed record IslandEdgeView(Axis Axis, double At, double From, double To, string HandleId);

[JsonConverter(typeof(JsonStringEnumConverter<Axis>))]
public enum Axis
{
    [JsonStringEnumMemberName("x")] X,
    [JsonStringEnumMemberName("y")] Y,
}

public sealed record SchematicView(
    IReadOnlyList<SymbolView> Placements,
    IReadOnlyList<WireView> Wires,
    IReadOnlyList<LabelView> Labels,
    IReadOnlyList<JunctionView> Junctions);

/// <summary>A part's symbol in the schematic; its id is its ref.</summary>
/// <param name="Symbol">The graphics, already placed, rotated and mirrored.</param>
public sealed record SymbolView(string Ref, IReadOnlyList<SymbolGraphic> Symbol, IReadOnlyList<SymbolPinView> Pins);

public sealed record SymbolPinView(string Number, Point At, string? Net = null);

/// <summary>A wire; its id is its index plus a hash of its ends.</summary>
public sealed record WireView(string Id, Point A, Point B, string? Net = null);

public sealed record LabelView(string Id, NetLabel Label);

public sealed record JunctionView(string Id, Point At);

public sealed record NetView(string Name, IReadOnlyList<string> Pins, bool IsGround);

/// <summary>Everything the editor flags. Pins read as "R1.2 (NET)", as in the agent's findProblems.</summary>
public sealed record ProblemList(
    IReadOnlyList<string> OpenPins,
    IReadOnlyList<string> ShortedPins,
    IReadOnlyList<string> NetsTooClose,
    IReadOnlyList<string> SplitNets,
    PinIssueCount PinIssues,
    IReadOnlyList<string> SpacingViolations,
    IReadOnlyList<string> UnconnectedPins,
    IReadOnlyList<string> PinsWithOtherNet,
    IReadOnlyList<string> LabelConflicts);

/// <summary>findPinIssues: how many placed leads are open or shorted, and on which parts.</summary>
public sealed record PinIssueCount(int Open, int Short, IReadOnlyList<string> RefsWithIssues);

/// <summary>Something the pointer can grab, for hit-testing in the DOM and the marquee highlight.</summary>
/// <param name="TargetId">The id of the part, island, wire or label it belongs to.</param>
/// <param name="Axis">For an island edge: the axis it moves along.</param>
public sealed record HandleView(string Id, HandleKind Kind, string TargetId, Rect Bounds, Axis? Axis = null);

[JsonConverter(typeof(JsonStringEnumConverter<HandleKind>))]
public enum HandleKind
{
    [JsonStringEnumMemberName("pin")] Pin,
    [JsonStringEnumMemberName("wire-segment")] WireSegment,
    [JsonStringEnumMemberName("wire-end")] WireEnd,
    [JsonStringEnumMemberName("label")] Label,
    [JsonStringEnumMemberName("part")] Part,
    [JsonStringEnumMemberName("island-edge")] IslandEdge,
    [JsonStringEnumMemberName("resize")] Resize,
}
