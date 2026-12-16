namespace Manhattan.Application.Access;

/// <summary>Who the sign-in provider says somebody is. The issuer and the subject together never change.</summary>
public sealed record ExternalIdentity(string Issuer, string Subject, string? Email, bool EmailVerified, string? Name);
