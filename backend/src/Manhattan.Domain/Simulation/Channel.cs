using System.Text.RegularExpressions;

namespace Manhattan.Domain.Simulation;

/// <summary>Something to look at in what an analysis measured.</summary>
/// <param name="Reading">The name of a reading, such as "Ic(Q2)".</param>
/// <param name="IsAbsolute">Without its sign, so that an NPN and a PNP can be compared.</param>
public sealed partial record Channel(string Reading, bool IsAbsolute = false)
{
    internal Channel Rename(string subject, string newSubject) => this with { Reading = RenameIn(Reading, subject, newSubject) };

    /// <summary>The same reading, when its part or its instrument is called otherwise.</summary>
    internal static string RenameIn(string reading, string subject, string newSubject) =>
        SubjectPattern().Replace(reading, found => found.Value == subject ? newSubject : found.Value);

    /// <summary>
    /// The part or the instrument in the name of a reading: Q2 in "Ic(Q2)", RV1 in "I(RV1.1-2)", V1 in "V1.Current" and R1
    /// in "R1.2", the name of a net.
    /// </summary>
    [GeneratedRegex(@"(?<=\()[^().]+(?=[.)])|^[^().]+(?=\.)")]
    private static partial Regex SubjectPattern();
}
