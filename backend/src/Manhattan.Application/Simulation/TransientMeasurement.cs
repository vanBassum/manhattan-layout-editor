using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What is known of what a circuit does over the time, after the answer of the simulator was checked.</summary>
/// <param name="Solution">Null when there is none that can be trusted. Half of one is never kept.</param>
/// <param name="Problem">Why there is none.</param>
internal sealed record TransientMeasurement(
    DrivenCircuit Driven, TransientSolution? Solution = null, TransientBalance? Balance = null, string? Problem = null)
{
    /// <summary>How far a signal may be from what was asked, as a part of it.</summary>
    private const double Deviation = 1e-6;

    private const double DeviationVolts = 1e-9;

    public static TransientMeasurement Of(DrivenCircuit driven, TransientRequest request, TransientAnswer answer)
    {
        if (answer.Solution is not { } solution)
        {
            return new(driven, Problem: answer.Problem);
        }

        if (ProblemIn(driven, request, solution) is { } problem)
        {
            return new(driven, Problem: problem);
        }

        var balance = TransientBalance.WorstOf(driven, solution);
        return balance.IsRight
            ? new(driven, solution, balance)
            : new(driven, null, balance, $"The answer of the simulator is wrong: the currents on {balance.Net} do not add up at {Time(balance.Seconds)}.");
    }

    /// <summary>Why the simulator did not come to the end. Null when it did.</summary>
    public static string? WhyStopped(TransientRequest request, TransientSolution solution)
    {
        var last = solution.Seconds.Length > 0 ? solution.Seconds[^1] : 0;
        if (request.EndsAt(last))
        {
            return null;
        }

        var where = solution.Trouble is { } trouble ? $" It found no answer at {trouble}." : "";
        return last <= 0
            ? $"The simulator did not get away from the start.{where} Most likely a model does not hold at this temperature, or the circuit has no state to start from."
            : $"The simulator stopped at {Time(last)}, before the end at {Time(request.Stop)}.{where} Another Max step or a longer edge can help.";
    }

    private static string? ProblemIn(DrivenCircuit driven, TransientRequest request, TransientSolution solution)
    {
        if (WhyStopped(request, solution) is { } stopped)
        {
            return stopped;
        }

        var seconds = solution.Seconds;
        if (Enumerable.Range(1, seconds.Length - 1).FirstOrDefault(k => !(seconds[k] > seconds[k - 1])) is > 0 and var back)
        {
            return $"The answer of the simulator is wrong: the time does not go on at {Time(seconds[back - 1])}.";
        }

        if (solution.Curves.Any(curve => Array.Exists(curve, value => !double.IsFinite(value))))
        {
            return $"The simulator gave no number at {Time(seconds[Enumerable.Range(0, seconds.Length).First(k => solution.Curves.Any(curve => !double.IsFinite(curve[k])))])}.";
        }

        foreach (var supply in driven.Circuit.Supplies.Where(supply => supply.Kind == SupplyKind.Voltage))
        {
            if (FirstOther(driven, supply, solution) is { } at)
            {
                return $"The answer of the simulator is wrong: {supply.Name} does not follow its signal at {Time(at)}.";
            }
        }

        if (Measurement.Of(driven.At(0), new(solution.At(0))).Problem is { } wrongStart)
        {
            return $"{wrongStart} That is at the start.";
        }

        return StorageLaw.BrokenIn(driven.Circuit, solution, request.Method) is { } broken
            ? $"The answer of the simulator is wrong: {broken.Element} does not do what its value says at {Time(broken.Seconds)}."
            : null;
    }

    /// <summary>The first moment at which a supply has another voltage than it should. Null when there is none.</summary>
    private static double? FirstOther(DrivenCircuit driven, Supply supply, TransientSolution solution)
    {
        var (signal, positive, negative) = (driven.SignalOf(supply), solution.Volts[supply.Positive], solution.Volts[supply.Negative]);
        for (var k = 0; k < positive.Length; k++)
        {
            var asked = signal?.ValueAt(solution.Seconds[k], supply.Value, driven.Start) ?? supply.Value;
            if (!(Math.Abs(positive[k] - negative[k] - asked) <= DeviationVolts + (Deviation * (Math.Abs(asked) + Math.Abs(negative[k]) + (signal?.Waveform?.Reach ?? 0)))))
            {
                return solution.Seconds[k];
            }
        }

        return null;
    }

    private static string Time(double seconds) => Quantity.Text(seconds, "s");
}
