using System.ComponentModel;
using Manhattan.Application.Projects;
using Manhattan.Domain.Boards;
using Manhattan.Domain.Designs;

namespace Manhattan.Application.Designs;

/// <summary>The board as data, in mm.</summary>
public sealed record BoardView(
    DesignStatus Status,
    [property: Description("The width of the cut between islands.")] double Isolation,
    IReadOnlyList<BoardPart> Parts,
    IReadOnlyList<BoardIsland> Islands,
    [property: Description("Parts that are missing here until their footprint is chosen.")] IReadOnlyList<string> PartsWithoutFootprint,
    [property: Description("Parts that are only in the schematic: on purpose, or because they are never on a board.")]
    IReadOnlyList<string> PartsNotOnBoard)
{
    internal static BoardView Of(DesignStatus status, Design design)
    {
        var leads = design.AnalyzeBoard().Leads.ToLookup(lead => lead.Pin.Part);
        return new(
            status,
            design.Board.Isolation,
            [
                .. from part in design.Parts.Values
                   let placement = part.BoardPlacement
                   where placement is not null
                   select BoardPart.Of(part, placement, leads[part.Reference]),
            ],
            [
                .. design.Board.Islands.Values.Select(island => new BoardIsland(
                    island.Net,
                    [.. island.Rects.Select(Numbers.Of)],
                    island.IsPlane,
                    [.. design.Board.Netlist.Nets[island.Net].Select(pin => pin.ToString())])),
            ],
            [.. design.Parts.Values.Where(part => part.NeedsFootprint).Select(part => part.Reference)],
            [.. design.Parts.Values.Where(part => part.BoardPlacement is null && !part.NeedsFootprint).Select(part => part.Reference)]);
    }
}

public sealed record BoardPart(
    string Reference,
    string Component,
    string Value,
    string Footprint,
    double X,
    double Y,
    double Rotation,
    [property: Description("The corners of the body as it lies on the board, each [x, y].")] double[][] Body,
    [property: Description("How far a lead can reach from the body.")] double MaxLeadLength,
    IReadOnlyList<BoardLead> Leads)
{
    internal static BoardPart Of(Part part, BoardPlacement placement, IEnumerable<Lead> leads)
    {
        var names = part.Definition.Pins.ToDictionary(pin => pin.Number, pin => pin.Name);
        return new(
            part.Reference,
            part.Definition.Id,
            part.Value,
            placement.Footprint.Name,
            Numbers.Round(placement.Position.X),
            Numbers.Round(placement.Position.Y),
            Numbers.Round(placement.Rotation),
            [.. placement.BodyCorners.Select(Short)],
            placement.Footprint.MaxLeadLength,
            [
                .. leads.Select(lead => new BoardLead(
                    lead.Pin.Number, names[lead.Pin.Number], lead.Net, Short(lead.Exit), Short(lead.End), lead.Status)),
            ]);
    }

    /// <summary>These follow from the rest and are only to look at, so a micrometre is precise enough.</summary>
    private static double[] Short(Domain.Geometry.Point point) => [Math.Round(point.X, 3), Math.Round(point.Y, 3)];
}

public sealed record BoardLead(
    string Pin,
    string? Name,
    string? Net,
    [property: Description("Where it leaves the body: [x, y].")] double[] From,
    [property: Description("Where it ends: [x, y].")] double[] To,
    [property: Description("connected: on its own island. open: not on its island. shorted: on another island. unused: on no net.")]
    LeadStatus Status);

public sealed record BoardIsland(
    string Net,
    [property: Description("Each [x, y, width, height].")] double[][] Rects,
    [property: Description("Whether this is the board itself, under the other islands.")] bool Plane,
    [property: Description("What has to be connected to it, such as \"R1.2\".")] IReadOnlyList<string> Pins);
