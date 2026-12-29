using System.Globalization;

namespace Manhattan.Domain.Simulation;

/// <summary>The environment around the circuit. There is one at most, so it has no name of its own to choose.</summary>
/// <param name="Celsius">Of all parts, in °C. Does not count with a formula.</param>
/// <param name="Formula">What the temperature follows from, such as "S1.Value + 5 °C". Empty: it is the given one.</param>
public sealed record BenchEnvironment(double Celsius, string Formula = "")
{
    internal const string Name = "Environment";

    /// <summary>What a formula calls its temperature.</summary>
    internal const string Setting = $"{Name}.Temperature";

    private const double Lowest = -55;
    private const double Highest = 175;

    internal static bool CanBe(double celsius) => celsius is >= Lowest and <= Highest;

    internal void Check()
    {
        InstrumentFormula.Check(Formula, "The formula of the environment");
        if (!CanBe(Celsius))
        {
            throw new DomainException(string.Create(
                CultureInfo.InvariantCulture, $"The temperature is from {Lowest} to {Highest} °C, not {Celsius} °C."));
        }
    }
}
