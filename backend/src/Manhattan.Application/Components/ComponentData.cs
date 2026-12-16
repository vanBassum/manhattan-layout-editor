using System.Collections.Immutable;
using System.ComponentModel;
using System.Text.Json.Serialization;
using Manhattan.Domain.Library;
using Manhattan.Domain.Schematics;

namespace Manhattan.Application.Components;

[Description("A kind of component: its pins, its symbol and the packages it comes in.")]
public sealed record ComponentData
{
    [Description("Small letters, digits and dashes, such as \"lm1875\". An id that is in use is changed.")]
    public required string Id { get; init; }

    public required string Name { get; init; }

    public required IReadOnlyList<ComponentPin> Pins { get; init; }

    [Description("How the symbol is drawn, in grid steps around its origin. Left out: a box with the pin names in it.")]
    public IReadOnlyList<GraphicData>? Graphics { get; init; }

    [Description("Where the reference and value start, [x, y] in grid steps from the origin. Left out: above the symbol.")]
    public double[]? TextPosition { get; init; }

    [Description("The preferred one first. Empty for something that is never on a board, such as an ideal source.")]
    public required IReadOnlyList<FootprintData> Footprints { get; init; }

    [Description("What it does in a circuit, for a simulation. npn and pnp need pins named C, B and E, a diode A and K, and a trimmer W. "
        + "none: it does nothing, such as a connector. Left out or unknown: a circuit with it cannot be simulated.")]
    public Behavior Behavior { get; init; }

    internal ComponentDefinition ToDefinition()
    {
        var pins = Pins.Select(pin => new SymbolPin(pin.Number, new(pin.X, pin.Y), pin.Direction)).ToImmutableArray();
        var names = Pins.GroupBy(pin => pin.Number).ToDictionary(pin => pin.Key, pin => pin.First().Name ?? pin.Key);
        var box = Symbol.Box(pins, number => names[number]);
        return new(
            Id,
            Name,
            [.. Pins.Select(pin => new PinDefinition(pin.Number, pin.Name))],
            new(
                pins,
                Graphics is null ? box.Graphics : [.. Graphics.Select(graphic => graphic.ToGraphic())],
                TextPosition is null ? box.TextPosition : Numbers.Point(TextPosition)),
            [.. Footprints.Select(footprint => footprint.ToFootprint())],
            Behavior);
    }

    public static ComponentData From(ComponentDefinition definition) => new()
    {
        Id = definition.Id,
        Name = definition.Name,
        Pins = ComponentPin.Of(definition),
        Graphics = [.. definition.Symbol.Graphics.Select(GraphicData.From)],
        TextPosition = Numbers.Of(definition.Symbol.TextPosition),
        Footprints = [.. definition.Footprints.Select(FootprintData.From)],
        Behavior = definition.Behavior,
    };
}

[Description("A pin of a symbol.")]
public sealed record ComponentPin
{
    public required string Number { get; init; }

    [Description("What the pin does, such as \"B\", \"IN+\" or \"K\".")]
    public string? Name { get; init; }

    [Description("Where a wire connects, in whole grid steps from the origin of the symbol.")]
    public required int X { get; init; }

    public required int Y { get; init; }

    [Description("The way the wire leaves the symbol.")]
    public required Direction Direction { get; init; }

    internal static IReadOnlyList<ComponentPin> Of(ComponentDefinition definition) =>
    [
        .. from pin in definition.Pins
           join end in definition.Symbol.Pins on pin.Number equals end.Number
           select new ComponentPin
           {
               Number = pin.Number,
               Name = pin.Name,
               X = end.End.X,
               Y = end.End.Y,
               Direction = end.Outward,
           },
    ];
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(LineData), "line")]
[JsonDerivedType(typeof(PolygonData), "polygon")]
[JsonDerivedType(typeof(RectData), "rect")]
[JsonDerivedType(typeof(CircleData), "circle")]
[JsonDerivedType(typeof(TextData), "text")]
public abstract record GraphicData
{
    internal abstract SymbolGraphic ToGraphic();

    internal static GraphicData From(SymbolGraphic graphic) => graphic switch
    {
        SymbolLine line => new LineData { Points = [.. line.Points.Select(Numbers.Of)] },
        SymbolPolygon polygon => new PolygonData { Points = [.. polygon.Points.Select(Numbers.Of)], Fill = polygon.Fill },
        SymbolRect rect => new RectData { Rect = Numbers.Of(rect.Area), Fill = rect.Fill },
        SymbolCircle circle => new CircleData { Center = Numbers.Of(circle.Center), Radius = circle.Radius, Fill = circle.Fill },
        SymbolText text => new TextData { Position = Numbers.Of(text.Position), Text = text.Text, Anchor = text.Anchor },
        _ => throw new ArgumentOutOfRangeException(nameof(graphic)),
    };
}

public sealed record LineData : GraphicData
{
    public required IReadOnlyList<double[]> Points { get; init; }

    internal override SymbolGraphic ToGraphic() => new SymbolLine([.. Points.Select(Numbers.Point)]);
}

public sealed record PolygonData : GraphicData
{
    public required IReadOnlyList<double[]> Points { get; init; }

    [Description("none: only the outline. solid: the colour of the lines. open: the background, hiding what is behind. body: the colour of a component.")]
    public Fill Fill { get; init; }

    internal override SymbolGraphic ToGraphic() => new SymbolPolygon(Fill, [.. Points.Select(Numbers.Point)]);
}

public sealed record RectData : GraphicData
{
    [Description("[x, y, width, height], with x and y the top left corner.")]
    public required double[] Rect { get; init; }

    public Fill Fill { get; init; }

    internal override SymbolGraphic ToGraphic() => new SymbolRect(Numbers.Rect(Rect), Fill);
}

public sealed record CircleData : GraphicData
{
    public required double[] Center { get; init; }

    public required double Radius { get; init; }

    public Fill Fill { get; init; }

    internal override SymbolGraphic ToGraphic() => new SymbolCircle(Numbers.Point(Center), Radius, Fill);
}

public sealed record TextData : GraphicData
{
    [Description("[x, y] of the start, middle or end of the text, on its baseline.")]
    public required double[] Position { get; init; }

    public required string Text { get; init; }

    public TextAnchor Anchor { get; init; }

    internal override SymbolGraphic ToGraphic() => new SymbolText(Numbers.Point(Position), Text, Anchor);
}

[Description("A package, seen from above, in mm around its own origin. It has no pads: each lead leaves the body at a fixed point and is bent to its island.")]
public sealed record FootprintData
{
    public required string Name { get; init; }

    [Description("What it looks like. axial: a body with a lead at both ends. can: round and standing. box: a standing block. chip: surface mount. "
        + "powerTab: a TO-126 or TO-220 standing on its leads. trimmer, to92, dip and row (a header) speak for themselves.")]
    public required PackageShape Shape { get; init; }

    [Description("[x, y, width, height] of the body, with x and y the top left corner.")]
    public required double[] Body { get; init; }

    [Description("The same pin numbers as the component has.")]
    public required IReadOnlyList<FootprintPinData> Pins { get; init; }

    [Description("How far an unbent lead sticks out of the body.")]
    public required double LeadLength { get; init; }

    [Description("How far a lead can reach.")]
    public required double MaxLeadLength { get; init; }

    internal Footprint ToFootprint() => new(
        Name,
        Shape,
        Numbers.Rect(Body),
        [.. Pins.Select(pin => new FootprintPin(pin.Number, new(pin.X, pin.Y), pin.Direction))],
        LeadLength,
        MaxLeadLength);

    internal static FootprintData From(Footprint footprint) => new()
    {
        Name = footprint.Name,
        Shape = footprint.Shape,
        Body = Numbers.Of(footprint.Body),
        Pins =
        [
            .. footprint.Pins.Select(pin => new FootprintPinData
            {
                Number = pin.Number,
                X = Numbers.Round(pin.Exit.X),
                Y = Numbers.Round(pin.Exit.Y),
                Direction = pin.Outward,
            }),
        ],
        LeadLength = Numbers.Round(footprint.LeadLength),
        MaxLeadLength = footprint.MaxLeadLength,
    };
}

public sealed record FootprintPinData
{
    public required string Number { get; init; }

    [Description("Where the lead leaves the body.")]
    public required double X { get; init; }

    public required double Y { get; init; }

    [Description("The way an unbent lead goes.")]
    public required Direction Direction { get; init; }
}
