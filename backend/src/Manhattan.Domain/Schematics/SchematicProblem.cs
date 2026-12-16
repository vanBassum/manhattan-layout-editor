using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Schematics;

/// <summary>Something in the schematic that is probably not meant.</summary>
public abstract record SchematicProblem
{
    public abstract string Message { get; }

    internal static IEnumerable<SchematicProblem> Find(IReadOnlyCollection<Part> parts, Connectivity connectivity)
    {
        foreach (var names in connectivity.Shorts)
        {
            yield return new NetsShorted(names);
        }

        foreach (var part in parts)
        {
            foreach (var pin in part.Pins)
            {
                var net = connectivity.Netlist.NetOf(pin);
                var meantToBeOpen = part.NoConnects.Contains(pin.Number);
                if (net is null && !meantToBeOpen)
                {
                    yield return new PinUnconnected(pin);
                }
                else if (net is not null && meantToBeOpen)
                {
                    yield return new NoConnectConnected(pin, net);
                }
            }
        }

        foreach (var end in connectivity.LooseEnds)
        {
            yield return new WireEndLoose(end);
        }

        foreach (var label in connectivity.LooseLabels)
        {
            yield return new LabelLoose(label);
        }
    }
}

public sealed record NetsShorted(IReadOnlyList<string> Nets) : SchematicProblem
{
    public override string Message => $"The nets {string.Join(" and ", Nets)} are connected to each other.";
}

public sealed record PinUnconnected(PinId Pin) : SchematicProblem
{
    public override string Message => $"{Pin} is connected to nothing.";
}

public sealed record NoConnectConnected(PinId Pin, string Net) : SchematicProblem
{
    public override string Message => $"{Pin} is marked as not connected, but is on {Net}.";
}

public sealed record WireEndLoose(GridPoint End) : SchematicProblem
{
    public override string Message => $"The wire end at {End} connects to nothing.";
}

public sealed record LabelLoose(NetLabel Label) : SchematicProblem
{
    public override string Message => $"The label {Label.Name} at {Label.Position} is on no wire or pin.";
}
