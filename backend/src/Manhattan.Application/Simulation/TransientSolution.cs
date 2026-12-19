using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <param name="Stop">Up to when, in s. It starts at 0.</param>
/// <param name="MaxStep">In s.</param>
/// <param name="Only">The nets and the elements to give the voltages and currents of, by name. Null for all of them.</param>
public sealed record TransientRequest(
    double Stop, double MaxStep, IntegrationMethod Method, Tolerances Tolerances, IReadOnlySet<string>? Only = null)
{
    /// <summary>Whether a measurement of which this is the last moment came to the end.</summary>
    public bool EndsAt(double seconds) => Math.Abs(seconds - Stop) <= 1e-6 * Stop;
}

/// <param name="Solution">Null when there is none, or it was not found.</param>
/// <param name="Problem">Why, for the user.</param>
public sealed record TransientAnswer(TransientSolution? Solution, string? Problem = null);

/// <summary>What a circuit does over the time, at every step that the simulator took. The steps are not equally long.</summary>
/// <param name="Simulator">What solved it, with its version.</param>
/// <param name="Seconds">The first is 0. The last is earlier than was asked when the simulator gave up.</param>
/// <param name="Volts">By net, ground included.</param>
/// <param name="SourceAmps">What each source delivers, by net.</param>
/// <param name="DiodeAmps">From anode to cathode, by name.</param>
/// <param name="InductorAmps">From its first pin to its second, by name.</param>
/// <param name="CapacitorAmps">From its first pin to its second, by name.</param>
/// <param name="Trouble">Where in the circuit it could not go on, such as "the base of Q1". Null when it says nothing about that.</param>
public sealed record TransientSolution(
    string Simulator,
    double[] Seconds,
    IReadOnlyDictionary<string, double[]> Volts,
    IReadOnlyDictionary<string, double[]> SourceAmps,
    IReadOnlyDictionary<string, double[]> DiodeAmps,
    IReadOnlyDictionary<string, TransistorCurves> TransistorAmps,
    IReadOnlyDictionary<string, double[]> InductorAmps,
    IReadOnlyDictionary<string, double[]> CapacitorAmps,
    string? Trouble = null)
{
    /// <summary>The circuit at one step, in the same form as a circuit at rest.</summary>
    public Solution At(int k)
    {
        Dictionary<string, double> Of(IReadOnlyDictionary<string, double[]> curves) => curves.ToDictionary(curve => curve.Key, curve => curve.Value[k]);
        return new(
            Simulator,
            Of(Volts),
            Of(SourceAmps),
            new Dictionary<string, double>(), // a measurement over the time has no supplies yet
            Of(DiodeAmps),
            TransistorAmps.ToDictionary(amps => amps.Key, amps => new TransistorAmps(amps.Value.Collector[k], amps.Value.Base[k], amps.Value.Emitter[k])),
            Of(InductorAmps),
            Of(CapacitorAmps));
    }

    internal IEnumerable<double[]> Curves => Volts.Values.Concat(SourceAmps.Values).Concat(DiodeAmps.Values).Concat(InductorAmps.Values)
        .Concat(CapacitorAmps.Values).Concat(TransistorAmps.Values.SelectMany(amps => new[] { amps.Collector, amps.Base, amps.Emitter }));
}

/// <summary>The currents into a transistor.</summary>
public sealed record TransistorCurves(double[] Collector, double[] Base, double[] Emitter);
