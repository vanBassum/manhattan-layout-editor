using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// An analysis that gives one value for every reading, such as the operating point. A sweep of it gives curves: it has no
/// axis of its own, as time or frequency would be.
/// </summary>
public interface IPointAnalysis
{
    /// <summary>What it can tell about a circuit, without measuring.</summary>
    IReadOnlyList<AvailableReading> ReadingsOf(Circuit circuit);

    /// <param name="circuits">Circuits without gaps, that differ only in temperature and values.</param>
    /// <returns>A result for each, in their order.</returns>
    Task<IReadOnlyList<PointResult>> MeasureAsync(IReadOnlyList<Circuit> circuits, CancellationToken cancellationToken);
}

/// <param name="Values">By the name of the reading. Null when there is no answer that can be trusted.</param>
/// <param name="Problem">Why there is none.</param>
/// <param name="State">The voltages and currents that the parts really have then. Null when the analysis has no such thing; then no limit is checked.</param>
public sealed record PointResult(IReadOnlyDictionary<string, double?>? Values, MeasurementMethod? Method, string? Problem, Solution? State = null);
