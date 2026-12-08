namespace Manhattan.Domain.Model;

/// <summary>A copper island: the union of one or more rectangles.</summary>
/// <param name="Plane">A copper-clad ground plane that other islands can sit on; null means not a plane.</param>
public sealed record Island(string Net, IReadOnlyList<Rect> Rects, bool? Plane = null);

/// <param name="Rotation">Degrees clockwise; any angle.</param>
/// <param name="Leads">
/// Bent lead ends by pin number, relative to the part's centre before rotation. Pins without an entry
/// use their default. Kept in insertion order and written in JS key order (see JsKeyOrder).
/// </param>
public sealed record Placement(
    string Ref,
    double X,
    double Y,
    double Rotation,
    OrderedDictionary<string, Point>? Leads = null);

public sealed record Layout(IReadOnlyList<Island> Islands, IReadOnlyList<Placement> Placements);
