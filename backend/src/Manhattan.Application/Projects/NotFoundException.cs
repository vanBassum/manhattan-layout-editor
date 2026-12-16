namespace Manhattan.Application.Projects;

/// <summary>What was asked for does not exist. The message says so to the user.</summary>
public sealed class NotFoundException(string message) : Exception(message);
