namespace Manhattan.Application.Access;

public sealed class AccessSettings
{
    /// <summary>The e-mail address of the one person who may use the application.</summary>
    public string AllowedEmail { get; set; } = "";
}
