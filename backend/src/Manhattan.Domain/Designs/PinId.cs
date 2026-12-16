namespace Manhattan.Domain.Designs;

/// <summary>A pin of a part, written as "R1.2".</summary>
public readonly record struct PinId(string Part, string Number) : IComparable<PinId>
{
    public int CompareTo(PinId other)
    {
        var order = NaturalOrder.Comparer.Compare(Part, other.Part);
        return order != 0 ? order : NaturalOrder.Comparer.Compare(Number, other.Number);
    }

    public override string ToString() => $"{Part}.{Number}";
}
