using Manhattan.Application.Projects;
using Manhattan.Domain;
using Microsoft.AspNetCore.Diagnostics;

namespace Manhattan.Api;

/// <summary>Answers what the caller can do something about with its message as the detail.</summary>
internal sealed class ErrorHandler(IProblemDetailsService problemDetails) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        (int Status, string Detail)? answer = exception switch
        {
            DomainException => (StatusCodes.Status400BadRequest, exception.Message),
            BadHttpRequestException bad => (
                bad.StatusCode, (bad.InnerException is { } cause ? InputProblem.Explain(cause) : null) ?? bad.Message),
            NotSupportedException when InputProblem.Explain(exception) is { } explanation => (StatusCodes.Status400BadRequest, explanation),
            NotFoundException => (StatusCodes.Status404NotFound, exception.Message),
            VersionConflictException => (StatusCodes.Status409Conflict, exception.Message),
            _ => null,
        };
        if (answer is not var (status, detail))
        {
            return false;
        }

        httpContext.Response.StatusCode = status;
        var context = new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = { Status = status, Detail = detail },
        };
        if (exception is VersionConflictException conflict)
        {
            context.ProblemDetails.Extensions["currentVersion"] = conflict.CurrentVersion;
        }

        return await problemDetails.TryWriteAsync(context);
    }
}
