using System.Text.RegularExpressions;

namespace Manhattan.Domain.Schematics;

/// <summary>Names the net at a point. Nets with the same name are one net, wherever their labels are.</summary>
public sealed partial record NetLabel
{
    public GridPoint Position { get; init; }

    public string Name { get; }

    public LabelStyle Style { get; }

    public Turn Rotation { get; }

    /// <param name="style">Left out: what the name suggests, such as a ground symbol for "GND".</param>
    public NetLabel(GridPoint position, string name, LabelStyle? style = null, Turn rotation = Turn.None)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new DomainException($"The label at {position} needs a name.");
        }

        Position = position;
        Name = name.Trim();
        Style = style ?? StyleFor(Name);
        Rotation = rotation;
    }

    /// <summary>A label on a pin, turned around when it would otherwise be drawn over the symbol of that pin.</summary>
    /// <param name="outward">The way a wire leaves the pin.</param>
    public static NetLabel OnPin(GridPoint position, Direction outward, string name)
    {
        var label = new NetLabel(position, name);
        var isOverSymbol = label.Style switch
        {
            LabelStyle.Ground => outward == Direction.Up,
            LabelStyle.Power => outward == Direction.Down,
            _ => false,
        };
        return isOverSymbol ? new(position, name, rotation: Turn.Half) : label;
    }

    /// <summary>Whether this is a usual name for ground.</summary>
    public static bool IsGround(string net) => GroundName().IsMatch(net);

    private static LabelStyle StyleFor(string name) =>
        IsGround(name) ? LabelStyle.Ground : SupplyName().IsMatch(name) ? LabelStyle.Power : LabelStyle.Name;

    [GeneratedRegex("^(GND|AGND|DGND|PGND|VSS|0|0V|EARTH|GROUND)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex GroundName();

    [GeneratedRegex(@"^(V\+|V-|VCC|VDD|VEE|[+-]?\d+(\.\d+)?V)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SupplyName();
}

/// <summary>How a label is drawn.</summary>
public enum LabelStyle
{
    Name,

    /// <summary>The name in a flag that points at the wire.</summary>
    Flag,
    Ground,
    Power,

    /// <summary>A point to connect the outside world to.</summary>
    Terminal,
}
