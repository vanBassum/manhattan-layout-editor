using System.Numerics;

namespace Manhattan.Application.Simulation;

/// <param name="Solution">Null when there is none, or it was not found.</param>
/// <param name="Problem">Why, for the user.</param>
public sealed record AcAnswer(AcSolution? Solution, string? Problem = null);

/// <summary>How a circuit answers a small signal, at every frequency that was asked.</summary>
/// <param name="AtRest">The operating point that the simulator started from.</param>
/// <param name="Waves">At the frequencies themselves.</param>
/// <param name="Beside">Just above each of them: how the phase differs there is the delay.</param>
public sealed record AcSolution(Solution AtRest, AcWaves Waves, AcWaves Beside)
{
    /// <summary>How much above, as a part of the frequency.</summary>
    public const double Distance = 1e-5;
}

/// <summary>The amplitude and phase of everything, each with a value for every frequency.</summary>
/// <param name="Hertz">As the simulator used them.</param>
/// <param name="Volts">By net, ground included.</param>
/// <param name="SupplyAmps">What each supply delivers out of its positive end, by name.</param>
/// <param name="DiodeAmps">From anode to cathode, by name.</param>
public sealed record AcWaves(
    IReadOnlyList<double> Hertz,
    IReadOnlyDictionary<string, Complex[]> Volts,
    IReadOnlyDictionary<string, Complex[]> SupplyAmps,
    IReadOnlyDictionary<string, Complex[]> DiodeAmps,
    IReadOnlyDictionary<string, TransistorWaves> TransistorAmps);

/// <summary>The currents into a transistor.</summary>
public sealed record TransistorWaves(Complex[] Collector, Complex[] Base, Complex[] Emitter);
