using Manhattan.Domain.Geometry;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Designs;

public sealed partial record Design
{
    /// <summary>
    /// Moves and turns symbols and takes the wires along: every pin stays connected to what it was connected to. Refused when
    /// there is no room for that.
    /// </summary>
    public Design MoveSymbols(params IReadOnlyCollection<SymbolMove> moves)
    {
        var moved = PlaceSymbols(moves);
        return moved with { Wiring = WireFollower.Follow(PartList, moved.PartList, Wiring) };
    }

    /// <summary>Moves and turns symbols and leaves the wiring where it is, to draw it again.</summary>
    public Design PlaceSymbols(params IReadOnlyCollection<SymbolMove> moves) =>
        moves.Aggregate(this, (design, move) =>
        {
            var part = Part(move.Reference);
            return design.With(part with
            {
                SymbolPlacement = part.SymbolPlacement with
                {
                    Position = move.Position,
                    Orientation = move.Orientation ?? part.SymbolPlacement.Orientation,
                },
            });
        });

    /// <summary>Puts the reference and value this far from the symbol, or where the symbol has them.</summary>
    public Design MoveText(string reference, Point? offset)
    {
        if (offset is { IsFinite: false })
        {
            throw new DomainException($"The text of {reference} needs a place.");
        }

        var part = Part(reference);
        return With(part with { SymbolPlacement = part.SymbolPlacement with { TextOffset = offset } });
    }

    public Design SetWires(IEnumerable<Wire> wires) =>
        this with { Wiring = Wiring with { Wires = [.. wires.Distinct()] } };

    public Design SetLabels(IEnumerable<NetLabel> labels) =>
        this with { Wiring = Wiring with { Labels = [.. labels.Distinct()] } };
}
