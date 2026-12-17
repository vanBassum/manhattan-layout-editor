using Manhattan.Domain.Schematics;

namespace Manhattan.Domain.Designs;

/// <summary>What to add to a design.</summary>
/// <param name="Definition">The id of a component of the design, or of the built-in library.</param>
public sealed record NewPart(string Reference, string Definition)
{
    public string Value { get; init; } = "";

    /// <summary>Left out: the only one of the component. When there are more, it still has to be chosen.</summary>
    public string? Footprint { get; init; }

    /// <summary>Where the symbol goes; left out: in a free spot.</summary>
    public GridPoint? Position { get; init; }

    public Orientation Orientation { get; init; }

    /// <summary>The nets to connect pins to, by pin number. Each gets a label on the pin.</summary>
    public IReadOnlyDictionary<string, string> Nets { get; init; } = new Dictionary<string, string>();
}
