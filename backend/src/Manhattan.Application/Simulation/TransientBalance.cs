using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// The net and the moment at which an answer over the time is the most wrong, as <see cref="CurrentBalance"/> is for a
/// circuit at rest.
/// </summary>
/// <param name="Rest">What is left of the sum of all currents, in A.</param>
/// <param name="Allowed">How much that may be.</param>
public sealed record TransientBalance(string Net, double Seconds, double Rest, double Allowed)
{
    /// <summary>Ten times what the simulator is asked for.</summary>
    private static readonly double AllowedAmps = 10 * Tolerances.OverTime.Amps;

    /// <summary>Of the largest current on the net at that moment.</summary>
    private const double AllowedPart = 1e-4;

    public bool IsRight => Rest <= Allowed;

    internal double PartOfAllowed => Rest / Allowed;

    internal static TransientBalance WorstOf(DrivenCircuit driven, TransientSolution solution)
    {
        var readings = new TransientReadings(driven, solution);
        var worst = new TransientBalance("", 0, 0, AllowedAmps);
        foreach (var net in CurrentsOf(driven.Circuit, solution, readings).Where(current => current.Net != Circuit.Ground)
                     .GroupBy(current => current.Net, current => current.Amps))
        {
            var (currents, capacitors) = (net.ToArray(), CapacitorsOn(net.Key, driven.Circuit, solution));
            for (var k = 0; k < solution.Seconds.Length; k++)
            {
                var (sum, largest) = (0.0, 0.0);
                foreach (var amps in currents)
                {
                    var value = amps(k);
                    sum += value;
                    largest = Math.Max(largest, Math.Abs(value));
                }

                var allowed = Math.Max(AllowedAmps, AllowedPart * largest);
                for (var c = 0; k > 0 && c < capacitors.Count; c++)
                {
                    var (farads, a, b) = capacitors[c];
                    allowed += StorageLaw.RoundingOf(farads, Math.Abs(a[k]) + Math.Abs(b[k]), solution.Seconds[k] - solution.Seconds[k - 1]);
                }

                var rest = Math.Abs(sum);
                if (rest > worst.PartOfAllowed * allowed)
                {
                    worst = new(net.Key, solution.Seconds[k], rest, allowed);
                }
            }
        }

        return worst;
    }

    private static List<(double Farads, double[] Volts, double[] Others)> CapacitorsOn(string net, Circuit circuit, TransientSolution solution) =>
    [
        .. circuit.Elements.OfType<Capacitor>().Where(capacitor => capacitor.From.Net == net || capacitor.To.Net == net)
            .Select(capacitor => (capacitor.Farads, solution.Volts[capacitor.From.Net], solution.Volts[capacitor.To.Net])),
    ];

    private static IEnumerable<(string Net, Func<int, double> Amps)> CurrentsOf(Circuit circuit, TransientSolution solution, TransientReadings readings)
    {
        foreach (var source in circuit.Sources)
        {
            var delivered = solution.SourceAmps[source.Net];
            yield return (source.Net, k => -delivered[k]);
        }

        foreach (var element in circuit.Elements)
        {
            if (element is Transistor transistor)
            {
                var amps = solution.TransistorAmps[transistor.Name];
                yield return (transistor.Collector.Net, k => amps.Collector[k]);
                yield return (transistor.Base.Net, k => amps.Base[k]);
                yield return (transistor.Emitter.Net, k => amps.Emitter[k]);
                continue;
            }

            var ((from, to), through) = (PinCurrents.EndsOf(element), readings.Through(element));
            yield return (from.Net, through);
            yield return (to.Net, k => -through(k));
        }
    }
}
