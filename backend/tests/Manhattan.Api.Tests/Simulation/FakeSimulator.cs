using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>A simulator for a test that only asks it one kind of question.</summary>
internal abstract class FakeSimulator : ICircuitSimulator
{
    public virtual Task<IReadOnlyList<Answer>> SolveAsync(
        IReadOnlyList<Circuit> circuits, Tolerances tolerances, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public virtual Task<IReadOnlyList<AcAnswer>> SolveAcAsync(
        IReadOnlyList<Circuit> circuits, Excitation excitation, FrequencyRange frequencies, Tolerances tolerances, CancellationToken cancellationToken) =>
        throw new NotSupportedException();

    public virtual Task<IReadOnlyList<TransientAnswer>> SolveTransientAsync(
        IReadOnlyList<DrivenCircuit> circuits, TransientRequest request, CancellationToken cancellationToken) =>
        throw new NotSupportedException();
}
