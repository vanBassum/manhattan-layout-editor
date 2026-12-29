namespace Manhattan.Domain.Simulation;

/// <summary>What a value is in, as powers of V, A and °C: a watt is V times A. A plain number has none.</summary>
internal readonly record struct Unit(int Volts, int Amps, int Degrees)
{
    /// <summary>The units that can be written after a number, and that have a name of their own.</summary>
    private static readonly (string Name, Unit Unit)[] Named =
    [
        ("V", new(1, 0, 0)), ("A", new(0, 1, 0)), ("W", new(1, 1, 0)), ("Ω", new(1, -1, 0)), ("S", new(-1, 1, 0)), ("°C", new(0, 0, 1)),
    ];

    public static IEnumerable<string> Names => Named.Select(unit => unit.Name);

    public bool IsPlain => this == default;

    /// <param name="name">Empty for a plain number.</param>
    public static Unit Called(string name) => name.Length == 0 ? default : Named.First(unit => unit.Name == name).Unit;

    public static Unit operator *(Unit a, Unit b) => new(a.Volts + b.Volts, a.Amps + b.Amps, a.Degrees + b.Degrees);

    public static Unit operator /(Unit a, Unit b) => new(a.Volts - b.Volts, a.Amps - b.Amps, a.Degrees - b.Degrees);

    /// <summary>How it is written, such as "Ω", or "V^2" when it has no name of its own. Empty for a plain number.</summary>
    public override string ToString()
    {
        var unit = this;
        return Array.Find(Named, named => named.Unit == unit).Name ?? string.Join('·', new[] { ("V", Volts), ("A", Amps), ("°C", Degrees) }
            .Where(part => part.Item2 != 0).Select(part => part.Item2 == 1 ? part.Item1 : $"{part.Item1}^{part.Item2}"));
    }
}
