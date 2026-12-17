using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Solves circuits. What it answers still has to be checked: a simulator can be wrong without saying so.</summary>
public interface ICircuitSimulator
{
    /// <summary>The state in which each circuit comes to rest. What one has for an answer does not depend on the others.</summary>
    /// <param name="circuits">
    /// Circuits without gaps. They are the same but for the temperature and the values of resistors, capacitors and sources, which
    /// makes many of them together a lot faster than one by one.
    /// </param>
    /// <returns>An answer for each, in their order.</returns>
    Task<IReadOnlyList<Answer>> SolveAsync(IReadOnlyList<Circuit> circuits, Tolerances tolerances, CancellationToken cancellationToken);

    /// <summary>How each circuit answers a small signal around the state in which it comes to rest.</summary>
    /// <param name="circuits"><inheritdoc cref="SolveAsync"/></param>
    /// <param name="excitation">A source that they all have.</param>
    /// <returns>An answer for each, in their order. It can have values that are no number.</returns>
    Task<IReadOnlyList<AcAnswer>> SolveAcAsync(
        IReadOnlyList<Circuit> circuits, Excitation excitation, FrequencyRange frequencies, Tolerances tolerances, CancellationToken cancellationToken);
}

/// <param name="Solution">Null when there is none, or it was not found.</param>
/// <param name="Problem">Why, for the user.</param>
public sealed record Answer(Solution? Solution, string? Problem = null);

/// <summary>How close a simulator has to come.</summary>
public sealed record Tolerances(double Relative, double Volts, double Amps)
{
    /// <summary>For every measurement of a circuit at rest, so that they can be compared.</summary>
    public static Tolerances AtRest { get; } = new(Relative: 1e-6, Volts: 1e-9, Amps: 1e-12);
}

/// <param name="Simulator">What solved it, with its version.</param>
/// <param name="Volts">By net, ground included.</param>
/// <param name="SourceAmps">What each source delivers, by net.</param>
/// <param name="DiodeAmps">From anode to cathode, by name.</param>
/// <param name="InductorAmps">From its first pin to its second, by name.</param>
public sealed record Solution(
    string Simulator,
    IReadOnlyDictionary<string, double> Volts,
    IReadOnlyDictionary<string, double> SourceAmps,
    IReadOnlyDictionary<string, double> DiodeAmps,
    IReadOnlyDictionary<string, TransistorAmps> TransistorAmps,
    IReadOnlyDictionary<string, double> InductorAmps);

/// <summary>The currents into a transistor.</summary>
public sealed record TransistorAmps(double Collector, double Base, double Emitter);
