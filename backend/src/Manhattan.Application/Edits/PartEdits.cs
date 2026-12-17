using System.ComponentModel;
using Manhattan.Application.Components;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;

namespace Manhattan.Application.Edits;

[Description("Adds a part to the schematic, and once it has a footprint to the board, in a free spot. The board connects it at the next update_board.")]
public sealed record AddPart : DesignEdit
{
    [Description("A new reference, such as \"R5\".")]
    public required string Reference { get; init; }

    [Description("The id of a component, from list_components or a define_component before this.")]
    public required string Component { get; init; }

    [Description("Such as \"10k\" or \"BC547\".")]
    public string Value { get; init; } = "";

    [Description("The package, by its name in the component. Left out: the only one the component has. When it has more, the part gets none and is not on the board until set_footprint; it can be simulated. Do not guess: leave it out when you do not know the package.")]
    public string? Footprint { get; init; }

    [Description("Where the origin of the symbol goes, in grid steps. Leave out both x and y for a free spot.")]
    public int? X { get; init; }

    public int? Y { get; init; }

    [Description("Clockwise: 0, 90, 180 or 270.")]
    public int Rotation { get; init; }

    [Description("Mirrors the symbol left to right, before it is turned.")]
    public bool Mirrored { get; init; }

    [Description("Connects pins by name, with a label on the pin. Best for supply and ground; draw wires for the rest.")]
    public IReadOnlyList<PinNet> Nets { get; init; } = [];

    public override Design Apply(Design design)
    {
        if (X is null != Y is null)
        {
            throw new DomainException($"{Reference} needs both x and y, or neither for a free spot.");
        }

        if (Nets.GroupBy(net => net.Pin).FirstOrDefault(pin => pin.Count() > 1) is { } twice)
        {
            throw new DomainException($"Pin {twice.Key} of {Reference} is given two nets.");
        }

        return design.AddPart(new(Reference, Component)
        {
            Value = Value,
            Footprint = Footprint,
            Position = X is { } x && Y is { } y ? new GridPoint(x, y) : null,
            Orientation = new(Turns.Parse(Rotation), Mirrored),
            Nets = Nets.ToDictionary(net => net.Pin, net => net.Net),
        });
    }
}

[Description("Removes parts from the schematic and the board. Wires stay where they are.")]
public sealed record RemoveParts : DesignEdit
{
    public required IReadOnlyList<string> References { get; init; }

    public override Design Apply(Design design) => design.RemoveParts(References);
}

[Description("Gives a part another reference. Everything else about it stays.")]
public sealed record RenamePart : DesignEdit
{
    public required string Reference { get; init; }

    public required string NewReference { get; init; }

    public override Design Apply(Design design) => design.RenamePart(Reference, NewReference);
}

[Description("Sets the value of a part, such as \"4k7\" or \"BD140\".")]
public sealed record SetValue : CircuitEdit
{
    public required string Reference { get; init; }

    public required string Value { get; init; }

    public override Design Apply(Design design) => design.SetValue(Reference, Value);

    internal override Setting Setting => Of(Value.Trim());

    internal override Setting? SettingIn(Design design) =>
        design.Parts.TryGetValue(Reference, out var part) ? Of(part.Value) : null;

    private static Setting Of(string value) => new(value.Length > 0 ? value : "no value");
}

[Description("Chooses the package of parts, also of those that have none yet or are kept off the board. Their leads are straightened; those on the board stay in their place, others get a free spot.")]
public sealed record SetFootprint : DesignEdit
{
    public required IReadOnlyList<string> References { get; init; }

    [Description("The name of a footprint that their component has. To take parts off the board, use keep_off_board.")]
    public required string Footprint { get; init; }

    public override Design Apply(Design design) => design.SetFootprint(References, Footprint);
}

[Description("Says that parts are not on the board on purpose, such as the load or a source outside it. They are then only in the schematic, and no footprint is missing. set_footprint puts them on it after all.")]
public sealed record KeepOffBoard : DesignEdit
{
    public required IReadOnlyList<string> References { get; init; }

    public override Design Apply(Design design) => design.KeepOffBoard(References);
}

[Description("Makes parts another kind of component, for example a transistor with its pins in another order. Wires do not move, so check the nets afterwards. A part in a package that the new kind lacks leaves the board until set_footprint, unless that kind has only one.")]
public sealed record SetComponent : DesignEdit
{
    public required IReadOnlyList<string> References { get; init; }

    [Description("The id of a component, as for add_part.")]
    public required string Component { get; init; }

    public override Design Apply(Design design) => design.AssignDefinition(References, Component);
}

[Description("Adds a component to this design, or changes it here and in every part that is one. For what list_components does not have. get_component gives an existing one in this form, to start from.")]
public sealed record DefineComponent : DesignEdit
{
    public required ComponentData Component { get; init; }

    public override Design Apply(Design design) => design.SaveDefinition(Component.ToDefinition());
}

[Description("Says which pins of a part are left unconnected on purpose. They get a cross and are no problem any more.")]
public sealed record SetNoConnects : DesignEdit
{
    public required string Reference { get; init; }

    [Description("All pin numbers that are meant to be open; none for an empty list.")]
    public required IReadOnlyList<string> Pins { get; init; }

    public override Design Apply(Design design) => design.SetNoConnects(Reference, Pins);
}
