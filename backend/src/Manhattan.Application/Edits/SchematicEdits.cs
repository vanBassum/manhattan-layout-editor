using System.ComponentModel;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Application.Edits;

[Description("Moves and turns symbols in the schematic. The wires go along and no connection changes; it is refused when there is no room for that.")]
public sealed record MoveSymbols : DesignEdit
{
    [Description("The symbols to move, all at once.")]
    public required IReadOnlyList<SymbolPlace> Symbols { get; init; }

    [Description("True leaves the wires where they are, to draw them again with set_wires. Connections then do change.")]
    public bool LeaveWires { get; init; }

    public override Design Apply(Design design)
    {
        var moves = Symbols.Select(symbol => symbol.ToMove(design)).ToList();
        return LeaveWires ? design.PlaceSymbols(moves) : design.MoveSymbols(moves);
    }
}

public sealed record SymbolPlace
{
    public required string Reference { get; init; }

    [Description("The origin of the symbol, in grid steps. Left out: as it is.")]
    public int? X { get; init; }

    public int? Y { get; init; }

    [Description("Clockwise: 0, 90, 180 or 270. Left out: as it is.")]
    public int? Rotation { get; init; }

    [Description("Mirrored left to right, before it is turned. Left out: as it is.")]
    public bool? Mirrored { get; init; }

    internal SymbolMove ToMove(Design design)
    {
        // An unknown part is refused by the move itself.
        var now = design.Parts.GetValueOrDefault(Reference)?.SymbolPlacement ?? new SymbolPlacement(default);
        return new(
            Reference,
            new(X ?? now.Position.X, Y ?? now.Position.Y),
            new(Rotation is { } rotation ? Turns.Parse(rotation) : now.Orientation.Rotation, Mirrored ?? now.Orientation.Mirrored));
    }
}

[Description("Moves the reference and value of a part in the schematic, when they are in the way of something.")]
public sealed record MoveText : DesignEdit
{
    public required string Reference { get; init; }

    [Description("The top left of the text, in grid steps from the origin of the symbol. Leave out both dx and dy for the usual place.")]
    public double? Dx { get; init; }

    public double? Dy { get; init; }

    public override Design Apply(Design design) => (Dx, Dy) switch
    {
        ({ } dx, { } dy) => design.MoveText(Reference, new Point(dx, dy)),
        (null, null) => design.MoveText(Reference, null),
        _ => throw new DomainException($"The text of {Reference} needs both dx and dy, or neither for the usual place."),
    };
}

[Description("Replaces all wires of the schematic.")]
public sealed record SetWires : DesignEdit
{
    [Description(WireData.Description)]
    public required IReadOnlyList<int[][]> Wires { get; init; }

    public override Design Apply(Design design) => design.SetWires(WireData.Parse(Wires));
}

[Description("Draws more wires.")]
public sealed record AddWires : DesignEdit
{
    [Description(WireData.Description)]
    public required IReadOnlyList<int[][]> Wires { get; init; }

    public override Design Apply(Design design) => design.SetWires(design.Wiring.Wires.AddRange(WireData.Parse(Wires)));
}

[Description("Removes wires.")]
public sealed record RemoveWires : DesignEdit
{
    [Description("The wires to remove, from end to end, exactly as get_schematic gives them.")]
    public required IReadOnlyList<int[][]> Wires { get; init; }

    public override Design Apply(Design design)
    {
        var removed = WireData.Parse(Wires).ToList();
        return removed.Find(wire => !design.Wiring.Wires.Contains(wire)) is { } unknown
            ? throw new DomainException($"There is no wire from {unknown.Start} to {unknown.End}.")
            : design.SetWires(design.Wiring.Wires.RemoveRange(removed));
    }
}

[Description("Replaces all net labels of the schematic.")]
public sealed record SetLabels : DesignEdit
{
    public required IReadOnlyList<LabelData> Labels { get; init; }

    public override Design Apply(Design design) => design.SetLabels(Labels.Select(label => label.ToLabel()));
}

[Description("Puts more net labels in the schematic.")]
public sealed record AddLabels : DesignEdit
{
    public required IReadOnlyList<LabelData> Labels { get; init; }

    public override Design Apply(Design design) =>
        design.SetLabels(design.Wiring.Labels.AddRange(Labels.Select(label => label.ToLabel())));
}

[Description("Removes the net labels at these points.")]
public sealed record RemoveLabels : DesignEdit
{
    [Description("Each [x, y], in grid steps.")]
    public required IReadOnlyList<int[]> Positions { get; init; }

    public override Design Apply(Design design)
    {
        var positions = Positions.Select(WireData.ParsePoint).ToHashSet();
        foreach (var position in positions.Where(p => !design.Wiring.Labels.Any(label => label.Position == p)))
        {
            throw new DomainException($"There is no label at {position}.");
        }

        return design.SetLabels(design.Wiring.Labels.Where(label => !positions.Contains(label.Position)));
    }
}

[Description("Names the net at a point. Labels with the same name are one net, wherever they are.")]
public sealed record LabelData
{
    public required string Name { get; init; }

    [Description("A point on a wire or on the end of a pin, in grid steps.")]
    public required int X { get; init; }

    public required int Y { get; init; }

    [Description("How it is drawn. name: only the text. flag: the text in a flag, for a net that continues elsewhere. "
        + "ground and power: the usual symbols. terminal: a point where instruments on the bench connect, such as a supply or "
        + "a meter, instead of drawing them; its name is its reference and the name of its net, so each terminal has its "
        + "own. Left out: what the name suggests.")]
    public LabelStyle? Style { get; init; }

    [Description("Clockwise: 0, 90, 180 or 270. At 0 ground points down and power up.")]
    public int Rotation { get; init; }

    internal NetLabel ToLabel() => new(new(X, Y), Name, Style, Turns.Parse(Rotation));

    internal static LabelData From(NetLabel label) => new()
    {
        Name = label.Name,
        X = label.Position.X,
        Y = label.Position.Y,
        Style = label.Style,
        Rotation = (int)label.Rotation,
    };
}

internal static class WireData
{
    public const string Description = "Each wire is a list of points [[x, y], [x, y], ...] in grid steps, with every step horizontal "
        + "or vertical. A wire connects at its ends and to whatever ends on it; wires that only cross do not connect.";

    public static IEnumerable<Wire> Parse(IEnumerable<int[][]> wires) => wires.SelectMany(points =>
        points.Length >= 2 ? Wire.Along([.. points.Select(ParsePoint)]) : throw new DomainException("A wire needs at least two points."));

    public static GridPoint ParsePoint(int[] numbers) => numbers is [var x, var y]
        ? new(x, y)
        : throw new DomainException($"A point is two numbers, [x, y]; not [{string.Join(", ", numbers)}].");
}

internal static class Turns
{
    public static Turn Parse(int degrees) => Enum.IsDefined((Turn)degrees)
        ? (Turn)degrees
        : throw new DomainException($"A symbol or label is turned by 0, 90, 180 or 270 degrees, not by {degrees}.");
}
