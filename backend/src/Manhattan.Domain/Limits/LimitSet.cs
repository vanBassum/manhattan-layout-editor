using System.Collections.Immutable;

namespace Manhattan.Domain.Limits;

/// <summary>Where limits come from, to look them up again.</summary>
public sealed record LimitSource
{
    public string Title { get; }

    /// <summary>A web address, or null.</summary>
    public string? Url { get; }

    public LimitSource(string title, string? url)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            throw new DomainException("Say which datasheet the limits come from, with its revision, such as \"onsemi BD139/D rev. 3\".");
        }

        url = string.IsNullOrWhiteSpace(url) ? null : url.Trim();
        if (url is not null && !(Uri.TryCreate(url, UriKind.Absolute, out var address) && address.Scheme is "http" or "https"))
        {
            throw new DomainException($"\"{url}\" is no web address. It starts with https://.");
        }

        (Title, Url) = (title.Trim(), url);
    }
}

/// <summary>
/// What a kind of part can take, as a datasheet says. It knows nothing of the design it is in: parts call it by its name.
/// So it can be taken to another design, or to a library, as it is.
/// </summary>
public sealed class LimitSet
{
    private const int MaxName = 60;

    /// <summary>What a part calls it by, such as "BD139" or "Metal film 0.25 W".</summary>
    public string Name { get; }

    /// <summary>The value of the parts that it is for by itself, such as "BD139". Null when it has to be chosen for a part.</summary>
    public string? Value { get; }

    public string? Manufacturer { get; }

    /// <summary>The footprints that it is for. None when the datasheet counts for any.</summary>
    public ImmutableArray<string> Packages { get; }

    public LimitSource Source { get; }

    public ImmutableArray<Limit> Limits { get; }

    public LimitSet(
        string name, string? value, string? manufacturer, IEnumerable<string> packages, LimitSource source, IEnumerable<Limit> limits)
    {
        Name = name.Trim();
        Value = Clean(value);
        Manufacturer = Clean(manufacturer);
        Packages = [.. packages.Select(package => package.Trim()).Where(package => package.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase)];
        Source = source;
        Limits = [.. limits];
        if (Name.Length is 0 or > MaxName)
        {
            throw new DomainException($"Limits need a name of at most {MaxName} characters, such as \"BD139\" or \"Metal film 0.25 W\".");
        }

        if (Value is not null && (Manufacturer is null || Packages.IsEmpty))
        {
            throw new DomainException(
                $"The limits \"{Name}\" are for every {Value}, so say who makes it and in which packages: that can make a difference. Or leave the value out, and choose them for each part.");
        }

        if (Limits.IsEmpty)
        {
            throw new DomainException($"There are no limits in \"{Name}\".");
        }

        if (Limits.GroupBy(limit => limit.Kind).FirstOrDefault(kind => kind.Count() > 1) is { } twice)
        {
            throw new DomainException($"\"{Name}\" has the limit {twice.Key} twice.");
        }
    }

    public bool IsFor(string package) => Packages.Contains(package, StringComparer.OrdinalIgnoreCase);

    private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}
