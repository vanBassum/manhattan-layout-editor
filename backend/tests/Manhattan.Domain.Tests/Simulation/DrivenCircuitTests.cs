using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class DrivenCircuitTests
{
    private static double? CycleIn(double stop, params Waveform?[] waves) => new DrivenCircuit(
        new(Design.Empty),
        [.. waves.Select((wave, k) => new Signal(ExcitationKind.Voltage, $"N{k}", wave))],
        StartPoint.Rest).CycleIn(stop);

    private static SineWave Sine(double hertz, double delay = 0) => new(0, 1, hertz, Delay: delay);

    [Fact]
    public void Signals_repeat_together_when_all_of_them_start_again()
    {
        Assert.Equal(1e-3, CycleIn(3e-3, Sine(1000)));
        Assert.Equal(1e-3, CycleIn(3e-3, Sine(1000), Sine(50_000)));
        Assert.Equal(1e-3, CycleIn(3e-3, Sine(3000), Sine(2000))!.Value, 1e-12);
        Assert.Equal(1.5e-3, CycleIn(3e-3));
    }

    [Fact]
    public void They_have_to_do_that_twice_after_they_began()
    {
        Assert.Equal(1e-3, CycleIn(2e-3, Sine(1000)));
        Assert.Null(CycleIn(1.9e-3, Sine(1000)));
        Assert.Null(CycleIn(2.5e-3, Sine(1000, delay: 1e-3)));
        Assert.Null(CycleIn(1.9e-3, Sine(3000), Sine(2000)));
    }

    [Fact]
    public void With_a_step_they_never_do() => Assert.Null(CycleIn(1, Sine(1000), new StepWave(0, 1, 1e-6)));
}
