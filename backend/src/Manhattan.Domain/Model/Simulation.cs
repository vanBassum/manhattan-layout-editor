namespace Manhattan.Domain.Model;

/// <summary>
/// A voltage source from a net to ground: "dc" (Volts), "sine" (also Hertz) or "square" (also Hertz and
/// EdgeSeconds, its rise and fall time). A wave swings between -Volts and +Volts.
/// One flat record rather than a type per shape, because the shape is not the first key in the file.
/// </summary>
public sealed record Source(string Net, string Shape, double Volts, double? Hertz = null, double? EdgeSeconds = null);

/// <param name="Models">SPICE model text by part value, e.g. "BC546".</param>
/// <param name="Trimmers">Each trimmer's wiper position by ref, 0 to 1; null until the user sets one.</param>
public sealed record Simulation(
    IReadOnlyList<Source> Sources,
    OrderedDictionary<string, string> Models,
    OrderedDictionary<string, double>? Trimmers = null);
