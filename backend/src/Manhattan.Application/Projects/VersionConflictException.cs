namespace Manhattan.Application.Projects;

/// <summary>A change was made on a version that is no longer the current one. The message says what happened since.</summary>
public sealed class VersionConflictException(string message, int currentVersion) : Exception(message)
{
    public int CurrentVersion { get; } = currentVersion;
}
