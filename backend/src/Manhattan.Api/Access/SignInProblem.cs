using Manhattan.Application.Access;

namespace Manhattan.Api.Access;

/// <summary>Why signing in did not work, as the login page of the viewer knows it.</summary>
internal static class SignInProblem
{
    public const string Cancelled = "cancelled";
    public const string Failed = "failed";
    public const string Unavailable = "unavailable";

    public static string Of(Refusal refusal) => refusal switch
    {
        Refusal.EmailUnverified => "email_unverified",
        Refusal.EmailInUse => "email_in_use",
        _ => "not_allowed",
    };

    public static string Page(string problem) => $"/login?error={problem}";
}
