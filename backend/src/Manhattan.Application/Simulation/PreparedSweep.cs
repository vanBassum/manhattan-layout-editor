using Manhattan.Application.Limits;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A sweep of a design, that can be measured: nothing is missing.</summary>
internal sealed record PreparedSweep
{
    public int Version { get; }

    public Design Design { get; }

    public Sweep Sweep { get; }

    /// <summary>The circuit at the first point.</summary>
    public Circuit First { get; }

    public LimitChecker Limits { get; }

    private PreparedSweep(int version, Design design, Sweep sweep, Circuit first) =>
        (Version, Design, Sweep, First, Limits) = (version, design, sweep, first, new(design));

    /// <summary>Refused when it cannot be measured.</summary>
    /// <param name="sweep">Null: along the sweeper on the bench.</param>
    public static PreparedSweep Of(int version, Design design, SweepData? sweep)
    {
        var asked = (sweep ?? new()).ToSweep(design);
        asked.Check(design);

        // The values of a sweep do not change what is missing: where they could, they are refused before.
        var first = new Circuit(asked.Over(design).First());
        return first.Gaps.Count == 0
            ? new(version, design, asked, first)
            : throw new DomainException($"Nothing was measured. {string.Join(' ', first.Gaps.Select(gap => gap.Message))}");
    }
}
