namespace Manhattan.Api.Contracts;

/// <summary>
/// The type slugs of every ProblemDetails (RFC 9457) the API answers with, and their status codes
/// (main plan §5.5). New types are added here, never renamed: clients switch on them.
/// </summary>
public static class ProblemTypes
{
    /// <summary>409: the batch named an expectedRevision that is no longer the head; carries currentRevision.</summary>
    public const string RevisionConflict = "revision-conflict";

    /// <summary>412: an If-Match that does not match the head's ETag.</summary>
    public const string PreconditionFailed = "precondition-failed";

    /// <summary>400: a command the domain refused; carries commandIndex, and the domain's text as detail.</summary>
    public const string InvalidCommand = "invalid-command";

    public const string NotFound = "not-found";

    /// <summary>400: a request that is not well-formed, before the domain sees it.</summary>
    public const string Validation = "validation";

    public const string ImportRejected = "import-rejected";

    /// <summary>429: a simulation is already running.</summary>
    public const string SimulationBusy = "simulation-busy";

    public const string SimulationTimeout = "simulation-timeout";

    /// <summary>A SPICE model text the model policy does not allow.</summary>
    public const string ModelPolicy = "model-policy";

    public const string Unauthorized = "unauthorized";

    public const string Forbidden = "forbidden";

    public static int StatusCode(string type) => type switch
    {
        RevisionConflict => StatusCodes.Status409Conflict,
        PreconditionFailed => StatusCodes.Status412PreconditionFailed,
        InvalidCommand or Validation or ImportRejected => StatusCodes.Status400BadRequest,
        NotFound => StatusCodes.Status404NotFound,
        SimulationBusy => StatusCodes.Status429TooManyRequests,
        SimulationTimeout => StatusCodes.Status504GatewayTimeout,
        ModelPolicy => StatusCodes.Status422UnprocessableEntity,
        Unauthorized => StatusCodes.Status401Unauthorized,
        Forbidden => StatusCodes.Status403Forbidden,
        _ => throw new ArgumentOutOfRangeException(nameof(type), type, "not a Manhattan problem type"),
    };

    /// <summary>A problem of one of the types above, with its status code and extra members (camelCase).</summary>
    public static IResult Problem(string type, string? detail = null, IDictionary<string, object?>? extensions = null) =>
        TypedResults.Problem(detail: detail, statusCode: StatusCode(type), type: type, extensions: extensions);
}
