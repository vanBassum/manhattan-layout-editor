using System.ComponentModel;
using Manhattan.Domain;
using Manhattan.Domain.Designs;

namespace Manhattan.Application.Edits;

[Description("Takes the connections of the schematic over on the board. Needed after every change of connections, and after add_part. "
    + "Copper goes along with its pins when a net is renamed or joined; a new net gets an island in a free spot.")]
public sealed record UpdateBoard : DesignEdit
{
    public override Design Apply(Design design) => design.UpdateBoard();
}

[Description("Moves or turns a part on the board. Bent leads go along.")]
public sealed record MovePart : DesignEdit
{
    public required string Reference { get; init; }

    [Description("The centre of the part, in mm. Left out: as it is.")]
    public double? X { get; init; }

    public double? Y { get; init; }

    [Description("Clockwise in degrees, any angle. Left out: as it is.")]
    public double? Rotation { get; init; }

    public override Design Apply(Design design)
    {
        if (X is null && Y is null && Rotation is null)
        {
            throw new DomainException($"Give x, y or rotation to move {Reference}.");
        }

        var now = design.Parts.GetValueOrDefault(Reference)?.BoardPlacement?.Position ?? default;
        return design.MovePart(Reference, new(X ?? now.X, Y ?? now.Y), Rotation);
    }
}

[Description("Bends a lead so that it ends at this point of the board. The lead runs straight from the body of the part to there.")]
public sealed record BendLead : DesignEdit
{
    public required string Reference { get; init; }

    [Description("The pin number.")]
    public required string Pin { get; init; }

    [Description("In mm. Keep it at least half the isolation width inside the island.")]
    public required double X { get; init; }

    public required double Y { get; init; }

    public override Design Apply(Design design) => design.BendLead(new(Reference, Pin), new(X, Y));
}

[Description("Puts all leads of a part back to how they leave its package.")]
public sealed record StraightenLeads : DesignEdit
{
    public required string Reference { get; init; }

    public override Design Apply(Design design) => design.StraightenLeads(Reference);
}

[Description("Gives a net this copper instead of what it has. Let islands of different nets share an edge: the cut runs along it. "
    + "They must not overlap.")]
public sealed record SetIsland : DesignEdit
{
    public required string Net { get; init; }

    [Description("The rectangles [x, y, width, height] in mm, with x and y the top left corner. Together they are the island, so they "
        + "have to touch or overlap over more than the isolation width.")]
    public required IReadOnlyList<double[]> Rects { get; init; }

    [Description("True when this net is the board itself, with the other islands as pads glued on top. Left out: as it is.")]
    public bool? Plane { get; init; }

    public override Design Apply(Design design) => design.SetIsland(new(
        Net, [.. Rects.Select(Numbers.Rect)], Plane ?? design.Board.Islands.GetValueOrDefault(Net)?.IsPlane ?? false));
}

[Description("Moves the whole island of a net.")]
public sealed record MoveIsland : DesignEdit
{
    public required string Net { get; init; }

    [Description("In mm.")]
    public required double Dx { get; init; }

    public required double Dy { get; init; }

    public override Design Apply(Design design) => design.MoveIsland(Net, new(Dx, Dy));
}

[Description("Sets the width of the cut between islands, for the whole board.")]
public sealed record SetIsolation : DesignEdit
{
    [Description("In mm, such as 0.4. Half of it comes off every edge of an island.")]
    public required double Width { get; init; }

    public override Design Apply(Design design) => design.SetIsolation(Width);
}
