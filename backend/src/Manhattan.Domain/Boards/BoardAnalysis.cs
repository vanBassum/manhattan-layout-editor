using System.Collections.Immutable;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Geometry;

namespace Manhattan.Domain.Boards;

public enum LeadStatus
{
    /// <summary>On no net, and touching no copper.</summary>
    Unused,

    /// <summary>On the copper of its own net only.</summary>
    Connected,

    /// <summary>On a net, but not on its copper. The cut between two islands is no copper.</summary>
    Open,

    /// <summary>On the copper of another net.</summary>
    Shorted,
}

/// <summary>A lead as it runs on the board, in mm, and what it connects to there.</summary>
public sealed record Lead(PinId Pin, Point Exit, Point End, string? Net, LeadStatus Status)
{
    public double Length => Exit.DistanceTo(End);
}

/// <summary>What a board does when it is built: where every lead ends up, and what is wrong.</summary>
public sealed class BoardAnalysis
{
    public ImmutableArray<Lead> Leads { get; }

    public ImmutableArray<BoardProblem> Problems { get; }

    internal BoardAnalysis(Board board, IReadOnlyCollection<Part> parts)
    {
        var leads = ImmutableArray.CreateBuilder<Lead>();
        var problems = ImmutableArray.CreateBuilder<BoardProblem>();
        var copper = board.Islands.Values.Select(island => (Island: island, Area: island.Copper(board.Isolation))).ToList();

        problems.AddRange(parts.Where(part => part.NeedsFootprint).GroupBy(part => part.Definition.Id).Select(same => new FootprintMissing(
            [.. same.Select(part => part.Reference)], [.. same.First().Definition.Footprints.Select(footprint => footprint.Name)])));

        foreach (var part in parts)
        {
            if (part.BoardPlacement is not { } placement)
            {
                continue;
            }

            foreach (var pin in part.Pins)
            {
                var (exit, end) = placement.Lead(pin.Number);
                var net = board.Netlist.NetOf(pin);
                var touched = Touched(copper, end);
                var other = touched.Find(touchedNet => touchedNet != net);
                var status = other is not null ? LeadStatus.Shorted
                    : net is null ? LeadStatus.Unused
                    : touched.Count > 0 ? LeadStatus.Connected
                    : LeadStatus.Open;
                var lead = new Lead(pin, exit, end, net, status);
                leads.Add(lead);

                if (status == LeadStatus.Shorted)
                {
                    problems.Add(new LeadShorted(pin, net, other!));
                }
                else if (status == LeadStatus.Open)
                {
                    problems.Add(new LeadOpen(pin, net!));
                }

                if (lead.Length > placement.Footprint.MaxLeadLength + Rect.Tolerance)
                {
                    problems.Add(new LeadTooLong(pin, lead.Length, placement.Footprint.MaxLeadLength));
                }
            }
        }

        foreach (var (island, area) in copper)
        {
            var pieces = area.CountPieces();
            if (pieces != 1)
            {
                problems.Add(new IslandBroken(island.Net, pieces));
            }

            // Pads lie on top of a plane, insulated from it.
            problems.AddRange(copper.Select(other => other.Island)
                .Where(other => NaturalOrder.Comparer.Compare(island.Net, other.Net) < 0
                    && !island.IsPlane && !other.IsPlane && island.Overlaps(other))
                .Select(other => new IslandsOverlap(island.Net, other.Net)));
        }

        Leads = leads.ToImmutable();
        Problems = problems.ToImmutable();
    }

    /// <summary>The nets a lead that ends here makes contact with. On a pad it does not reach the plane underneath.</summary>
    private static List<string> Touched(IReadOnlyCollection<(Island Island, Region Area)> copper, Point end)
    {
        var touched = copper.Where(item => item.Area.Contains(end)).Select(item => item.Island).ToList();
        return [.. (touched.Exists(island => !island.IsPlane) ? touched.Where(island => !island.IsPlane) : touched).Select(island => island.Net)];
    }
}
