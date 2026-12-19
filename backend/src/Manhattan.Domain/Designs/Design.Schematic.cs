using System.Collections.Immutable;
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

    /// <summary>
    /// The labels of the schematic. A terminal is a point where the bench connects instruments, by its name: so no two
    /// terminals have the same one. A design that has that already keeps it, until it is put right.
    /// </summary>
    public Design SetLabels(IEnumerable<NetLabel> labels)
    {
        ImmutableArray<NetLabel> all = [.. labels.Distinct()];
        var known = TerminalsTwice(Wiring.Labels);
        if (TerminalsTwice(all).FirstOrDefault(name => !known.Contains(name)) is { } twice)
        {
            throw new DomainException(
                $"There is already a terminal {twice}. A terminal is connected to by its name, so each has its own.");
        }

        return this with { Wiring = Wiring with { Labels = all } };
    }

    private static HashSet<string> TerminalsTwice(IEnumerable<NetLabel> labels) =>
    [
        .. labels.Where(label => label.Style == LabelStyle.Terminal)
            .GroupBy(label => label.Name)
            .Where(same => same.Count() > 1)
            .Select(same => same.Key),
    ];
}
