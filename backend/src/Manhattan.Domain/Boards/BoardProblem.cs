using System.Globalization;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Boards;

/// <summary>Something that keeps the board from working when it is built like this.</summary>
public abstract record BoardProblem
{
    public abstract string Message { get; }
}

/// <param name="Parts">All of the same component.</param>
public sealed record FootprintMissing(IReadOnlyList<string> Parts, IReadOnlyList<string> Choices) : BoardProblem
{
    public override string Message =>
        $"Not on the board, as the footprint is not chosen yet: {string.Join(", ", Parts)}. "
        + $"Choose from {string.Join(", ", Choices)}, or keep off the board.";
}

public sealed record LeadOpen(PinId Pin, string Net) : BoardProblem
{
    public override string Message => $"{Pin} does not reach the copper of {Net}.";
}

public sealed record LeadShorted(PinId Pin, string? Net, string TouchedNet) : BoardProblem
{
    public override string Message => $"{Pin} ({Net ?? "no net"}) is on the copper of {TouchedNet}.";
}

public sealed record LeadTooLong(PinId Pin, double Length, double MaxLength) : BoardProblem
{
    public override string Message => string.Create(
        CultureInfo.InvariantCulture, $"The lead of {Pin} is {Length:0.##} mm long; it can reach {MaxLength:0.##} mm.");
}

public sealed record IslandsOverlap(string Net, string OtherNet) : BoardProblem
{
    public override string Message => $"The islands of {Net} and {OtherNet} overlap.";
}

/// <param name="Pieces">0 when the cuts around it leave no copper at all.</param>
public sealed record IslandBroken(string Net, int Pieces) : BoardProblem
{
    public override string Message => Pieces == 0
        ? $"The island of {Net} is too narrow: the cuts around it leave no copper."
        : $"The copper of {Net} is in {Pieces} separate pieces.";
}
