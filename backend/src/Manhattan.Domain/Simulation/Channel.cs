using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

/// <summary>Something to look at in what an analysis measured.</summary>
/// <param name="Reading">The name of a reading, such as "Ic(Q2)".</param>
/// <param name="IsAbsolute">Without its sign, so that an NPN and a PNP can be compared.</param>
public sealed partial record Channel(string Reading, bool IsAbsolute = false)
{
    internal Channel RenamePart(string reference, string newReference) =>
        this with { Reading = RenamePartIn(Reading, reference, newReference) };

    internal static string RenamePartIn(string reading, string reference, string newReference) =>
        PartPattern().Replace(reading, part => part.Value == reference ? newReference : part.Value);

    /// <summary>The part in the name of a reading: Q2 in "Ic(Q2)", RV1 in "I(RV1.1-2)" and R1 in "R1.2", the name of a net.</summary>
    [GeneratedRegex(@"(?<=\()[^().]+(?=[.)])|^[^().]+(?=\.)")]
    private static partial Regex PartPattern();
}
