using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Solves circuits. What it answers still has to be checked: a simulator can be wrong without saying so.</summary>
public interface ICircuitSimulator
{
    /// <summary>The state in which a circuit comes to rest.</summary>
    /// <param name="circuit">A circuit without gaps.</param>
    /// <exception cref="NoSolutionException">There is none, or it was not found.</exception>
    Task<Solution> SolveAsync(Circuit circuit, Tolerances tolerances, CancellationToken cancellationToken);
}

/// <summary>How close a simulator has to come.</summary>
public sealed record Tolerances(double Relative, double Volts, double Amps);

/// <param name="Simulator">What solved it, with its version.</param>
/// <param name="Volts">By net, ground included.</param>
/// <param name="SourceAmps">What each source delivers, by net.</param>
/// <param name="DiodeAmps">From anode to cathode, by name.</param>
public sealed record Solution(
    string Simulator,
    IReadOnlyDictionary<string, double> Volts,
    IReadOnlyDictionary<string, double> SourceAmps,
    IReadOnlyDictionary<string, double> DiodeAmps,
    IReadOnlyDictionary<string, TransistorAmps> TransistorAmps);

/// <summary>The currents into a transistor.</summary>
public sealed record TransistorAmps(double Collector, double Base, double Emitter);

/// <summary>The message says why, for the user.</summary>
public sealed class NoSolutionException(string message) : Exception(message);
