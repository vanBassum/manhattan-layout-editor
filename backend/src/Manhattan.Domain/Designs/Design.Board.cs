using Manhattan.Domain.Boards;
using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Designs;

public sealed partial record Design
{
    /// <summary>
    /// Takes the connections of the schematic over on the board. Copper goes along with its pins to a net's new name; a new
    /// net gets an island.
    /// </summary>
    public Design UpdateBoard() => Follow(BoardNetlist());

    /// <summary>Moves a part on the board with its leads. What is left out stays as it is.</summary>
    /// <param name="position">In mm.</param>
    /// <param name="rotation">Clockwise in degrees.</param>
    public Design MovePart(string reference, Point? position = null, double? rotation = null)
    {
        var (part, placement) = PartOnBoard(reference);
        if (position is { IsFinite: false } || (rotation is { } angle && !double.IsFinite(angle)))
        {
            throw new DomainException($"{reference} needs a place on the board.");
        }

        return With(part with
        {
            BoardPlacement = placement with
            {
                Position = position ?? placement.Position,
                Rotation = rotation ?? placement.Rotation,
            },
        });
    }

    /// <summary>Bends a lead so that it ends at this point of the board.</summary>
    public Design BendLead(PinId pin, Point end)
    {
        var (part, placement) = PartOnBoard(pin.Part);
        part.RequirePin(pin.Number);
        return end.IsFinite
            ? With(part with { BoardPlacement = placement.BendLead(pin.Number, end) })
            : throw new DomainException($"The lead of {pin} needs a place to end.");
    }

    public Design StraightenLeads(string reference)
    {
        var (part, placement) = PartOnBoard(reference);
        return With(part with { BoardPlacement = new(placement.Footprint, placement.Position, placement.Rotation) });
    }

    /// <summary>Gives a net this copper instead of what it has.</summary>
    public Design SetIsland(Island island) => this with { Board = Board.SetIsland(island) };

    public Design MoveIsland(string net, Point distance) => SetIsland(Board.Island(net).MoveBy(distance));

    public Design SetIsolation(double isolation) => this with { Board = Board.SetIsolation(isolation) };

    private (Part Part, BoardPlacement Placement) PartOnBoard(string reference)
    {
        var part = Part(reference);
        return (part, part.BoardPlacement ?? throw new DomainException($"{reference} is not on the board."));
    }
}
