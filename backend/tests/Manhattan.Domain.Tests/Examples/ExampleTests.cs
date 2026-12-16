using Manhattan.Domain.Boards;
using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Tests.Examples;

/// <summary>Real circuits with the outcomes of the old editor.</summary>
public sealed class ExampleTests
{
    public static TheoryData<string> Names => ["astable", "sziklai"];

    [Theory]
    [MemberData(nameof(Names))]
    public void The_schematic_gives_the_same_nets(string name)
    {
        var example = Example.Load(name);

        var connectivity = example.Design.Connect();

        Assert.Equal(
            example.Expected.Nets.Select(net => $"{net.Key}: {string.Join(' ', net.Value)}").Order(),
            connectivity.Netlist.Nets.Select(net => $"{net.Key}: {string.Join(' ', net.Value)}").Order());
        Assert.Equal(example.Expected.Junctions, connectivity.Junctions.Length);
        Assert.Empty(example.Design.CheckSchematic());
    }

    [Theory]
    [MemberData(nameof(Names))]
    public void Every_lead_ends_on_its_copper_where_it_did(string name)
    {
        var example = Example.Load(name);

        var board = example.Design.AnalyzeBoard();

        Assert.Empty(board.Problems);
        Assert.Equal(example.Expected.Leads.Count, board.Leads.Length);
        Assert.All(board.Leads, lead =>
        {
            var expected = example.Expected.Leads[lead.Pin.ToString()];
            Assert.Equal(LeadStatus.Connected, lead.Status);
            Assert.Equal(expected.X, lead.End.X, tolerance: 0.006);
            Assert.Equal(expected.Y, lead.End.Y, tolerance: 0.006);
            Assert.Equal(expected.Length, lead.Length, tolerance: 0.006);
        });
        Assert.Empty(example.Design.PinsToUpdate());
    }

    [Theory]
    [MemberData(nameof(Names))]
    public void Every_symbol_can_move_and_turn_without_changing_a_connection(string name)
    {
        var design = Example.Load(name).Design;
        var moved = 0;
        foreach (var part in design.Parts.Values)
        {
            foreach (var (dx, dy, turn) in new[] { (1, 0, 0), (0, -1, 0), (-2, 1, 0), (0, 0, 90), (30, 40, 180) })
            {
                var placement = part.SymbolPlacement;
                var orientation = placement.Orientation with
                {
                    Rotation = (Turn)(((int)placement.Orientation.Rotation + turn) % 360),
                };
                try
                {
                    var after = design.MoveSymbols(
                        new SymbolMove(part.Reference, placement.Position + new GridPoint(dx, dy), orientation));
                    Assert.Empty(after.Connect().Netlist.PinsConnectedOtherwiseIn(design.Connect().Netlist));
                    Assert.Empty(after.CheckSchematic());
                    moved++;
                }
                catch (DomainException)
                {
                    // Refused: no room. The design is as it was.
                }
            }
        }

        Assert.InRange(moved, design.Parts.Count * 4, design.Parts.Count * 5);
    }
}
