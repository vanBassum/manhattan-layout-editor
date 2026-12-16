namespace Manhattan.Domain;

/// <summary>A request that breaks a rule of the domain. The message is meant for whoever made the request.</summary>
public sealed class DomainException(string message) : Exception(message);
