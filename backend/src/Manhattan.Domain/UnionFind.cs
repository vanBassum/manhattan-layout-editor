namespace Manhattan.Domain;

/// <summary>Puts things in groups: whatever is joined, directly or through others, is in one group.</summary>
internal sealed class UnionFind<T>
    where T : notnull
{
    private readonly Dictionary<T, T> _parents = [];

    /// <summary>The thing that stands for the whole group of <paramref name="item"/>.</summary>
    public T GroupOf(T item)
    {
        while (_parents.TryGetValue(item, out var parent))
        {
            item = parent;
        }

        return item;
    }

    public void Join(T a, T b)
    {
        var (groupA, groupB) = (GroupOf(a), GroupOf(b));
        if (!groupA.Equals(groupB))
        {
            _parents[groupA] = groupB;
        }
    }
}
