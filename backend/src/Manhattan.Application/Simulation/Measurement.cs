using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What is known of a circuit at rest, after the answer of the simulator was checked.</summary>
/// <param name="Solution">Null when there is none that can be trusted, like the readings.</param>
/// <param name="Problem">Why there is none, when the circuit has no gaps.</param>
internal sealed record Measurement(
    Circuit Circuit,
    Solution? Solution = null,
    OperatingPointReadings? Readings = null,
    MeasurementMethod? Method = null,
    string? Problem = null)
{
    public static Measurement Of(Circuit circuit, Answer answer)
    {
        if (answer.Solution is not { } solution)
        {
            return new(circuit, Problem: answer.Problem);
        }

        var balance = CurrentBalance.WorstOf(circuit, solution);
        var method = new MeasurementMethod(solution.Simulator, Tolerances.AtRest, balance);
        return balance.IsRight
            ? new(circuit, solution, OperatingPointReadings.Of(circuit, solution), method)
            : new(
                circuit,
                Method: method,
                Problem: $"The answer of the simulator is wrong: the currents on {balance.Net} do not add up.");
    }
}
