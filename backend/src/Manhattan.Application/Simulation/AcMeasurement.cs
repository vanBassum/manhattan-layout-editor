using System.Numerics;
using Manhattan.Application.Drawings;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What is known of how a circuit answers small signals, after the answer of the simulator was checked.</summary>
/// <param name="AtRest">The operating point that it is around.</param>
/// <param name="Solution">Null when there is none that can be trusted. Half of one is never kept.</param>
/// <param name="Problem">Why there is none.</param>
internal sealed record AcMeasurement(Measurement? AtRest, AcSolution? Solution = null, AcBalance? Balance = null, string? Problem = null)
{
    /// <summary>How far a frequency or the signal itself may be from what was asked, as a part of it.</summary>
    private const double Deviation = 1e-6;

    public static AcMeasurement Of(Circuit circuit, Excitation excitation, FrequencyRange frequencies, AcAnswer answer)
    {
        if (answer.Solution is not { } solution)
        {
            return new(null, Problem: answer.Problem);
        }

        var atRest = Measurement.Of(circuit, new(solution.AtRest));
        if (atRest.Solution is null)
        {
            return new(atRest, Problem: atRest.Problem);
        }

        var asked = frequencies.Values;
        if ((ProblemIn(solution.Waves, asked, 1) ?? ProblemIn(solution.Beside, asked, 1 + AcSolution.Distance)) is { } problem)
        {
            return new(atRest, Problem: problem);
        }

        var balance = new[] { solution.Waves, solution.Beside }.Select(waves => AcBalance.WorstOf(circuit, excitation, waves))
            .MaxBy(balance => balance.PartOfAllowed)!;
        return balance.IsRight
            ? new(atRest, solution, balance)
            : new(
                atRest,
                Balance: balance,
                Problem: $"The answer of the simulator is wrong: the small currents on {balance.Net} do not add up at {Measured.Text(balance.Hertz, "Hz")}.");

        string? ProblemIn(AcWaves waves, IReadOnlyList<double> asked, double factor)
        {
            if (waves.Hertz.Count != asked.Count
                || waves.Hertz.Zip(asked).Any(pair => !(Math.Abs(pair.First - (pair.Second * factor)) <= Deviation * pair.Second)))
            {
                return $"The simulator stopped halfway: it gave {waves.Hertz.Count} of the {asked.Count} frequencies.";
            }

            var curves = waves.Volts.Values.Concat(waves.SourceAmps.Values).Concat(waves.DiodeAmps.Values)
                .Concat(waves.TransistorAmps.Values.SelectMany(amps => new[] { amps.Collector, amps.Base, amps.Emitter })).ToList();
            var broken = Enumerable.Range(0, asked.Count).Where(k => curves.Exists(curve => !Complex.IsFinite(curve[k]))).ToList();
            if (broken.Count > 0)
            {
                return $"The simulator gave no number at {broken.Count} of the {asked.Count} frequencies. "
                    + "The operating point is right, so the cause is most likely a model that does not hold at this temperature.";
            }

            return circuit.Sources.FirstOrDefault(source => !HasItsSignal(source, waves)) is { } wrong
                ? $"The answer of the simulator is wrong: {wrong.Net} does not have the signal of its source."
                : null;
        }

        bool HasItsSignal(VoltageSource source, AcWaves waves)
        {
            var isExcited = (excitation.Kind, excitation.Subject) == (ExcitationKind.Voltage, source.Net);
            var signal = isExcited ? AcCurrents.SignalOf(excitation) : Complex.Zero;
            return Array.TrueForAll(waves.Volts[source.Net], volts => (volts - signal).Magnitude <= Deviation * excitation.Amplitude);
        }
    }
}
