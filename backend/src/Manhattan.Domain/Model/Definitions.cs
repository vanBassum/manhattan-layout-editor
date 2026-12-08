using System.Text.Json.Serialization;

namespace Manhattan.Domain.Model;

// A definition says what a kind of part is: its pins, schematic symbol and footprints. Closed sets of
// names (fill, anchor, shape ...) stay strings: the editor does not check them either.

/// <summary>A pin of a symbol or footprint around the definition's origin, with the direction a wire or lead leaves it.</summary>
public sealed record PinDefinition(string Number, double X, double Y, double Dx, double Dy);

public sealed record DefinitionPin(string Number, string? Name = null);

/// <param name="Label">Top-left of the reference and value text.</param>
public sealed record SymbolDefinition(IReadOnlyList<PinDefinition> Pins, IReadOnlyList<SymbolGraphic> Graphics, Point Label);

/// <param name="Shape">How the body is drawn: axial, radial, smd, to92, to126, trimmer, dip or row.</param>
/// <param name="Pins">Where each lead leaves the body, and the unit direction it points away from it.</param>
/// <param name="LeadLength">How far unbent leads stick out beyond the body.</param>
/// <param name="MaxLeadLength">Leads longer than this are flagged.</param>
/// <param name="Led">Drawn in LED colour.</param>
/// <param name="Band">A band at the first pin, the way a diode marks its cathode.</param>
public sealed record FootprintDefinition(
    string Shape,
    Rect Body,
    IReadOnlyList<PinDefinition> Pins,
    double LeadLength,
    double MaxLeadLength,
    bool? Led = null,
    bool? Band = null);

/// <param name="Footprints">By footprint name, e.g. "R1206"; a part picks one.</param>
public sealed record ComponentDefinition(
    string Name,
    IReadOnlyList<DefinitionPin> Pins,
    SymbolDefinition Symbol,
    OrderedDictionary<string, FootprintDefinition> Footprints);

/// <summary>
/// A drawing element of a symbol, in mm, y down. Points are [x, y] pairs.
/// Fills: solid, body, power, open, box or none (types.ts lists which go with which element).
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(LineGraphic), "line")]
[JsonDerivedType(typeof(PolygonGraphic), "polygon")]
[JsonDerivedType(typeof(RectGraphic), "rect")]
[JsonDerivedType(typeof(CircleGraphic), "circle")]
[JsonDerivedType(typeof(TextGraphic), "text")]
public abstract record SymbolGraphic;

public sealed record LineGraphic(IReadOnlyList<IReadOnlyList<double>> Points) : SymbolGraphic;

/// <summary>
/// The editor writes a polygon's fill before its points (arrowHead) and after them (the diode body).
/// Fill first is the canonical order, being the one more projects have: every transistor, trimmer and LED.
/// </summary>
public sealed record PolygonGraphic(string Fill, IReadOnlyList<IReadOnlyList<double>> Points) : SymbolGraphic;

public sealed record RectGraphic(double X, double Y, double W, double H, string Fill) : SymbolGraphic;

public sealed record CircleGraphic(double X, double Y, double R, string Fill) : SymbolGraphic;

/// <param name="Anchor">start, middle or end.</param>
/// <param name="Style">pin-number or mark.</param>
public sealed record TextGraphic(double X, double Y, string Text, string Anchor, string Style) : SymbolGraphic;
