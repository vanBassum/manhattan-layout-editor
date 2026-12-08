namespace Manhattan.Domain;

/// <summary>
/// The one error whose message is meant for the user (or agent): its text equals the TS error text,
/// so the backend reports the same messages the editor does.
/// </summary>
public class DomainException(string message) : Exception(message)
{
    /// <summary>Which command of a batch failed; set by <see cref="Commands.CommandCatalog"/>.</summary>
    public int? CommandIndex { get; init; }
}
