using System.Reflection;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Microsoft.OpenApi;

namespace Manhattan.Api;

internal static class OpenApi
{
    /// <summary>
    /// The build starts the application to write the document. There are no settings and no database then, so nothing is
    /// checked, and what that breaks is not worth a message.
    /// </summary>
    public static void PrepareForBuild(this WebApplicationBuilder builder)
    {
        if (Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider")
        {
            builder.Services.RemoveAll<IStartupValidator>();
            builder.Logging.ClearProviders();
        }
    }

    /// <summary>
    /// Says that "type" is always there where it tells one kind of edit or drawn item from another. The generated
    /// document leaves that out, and then the client cannot tell them apart.
    /// </summary>
    public static void Configure(OpenApiOptions options) => options.AddSchemaTransformer((schema, _, _) =>
    {
        foreach (var kind in schema.AnyOf ?? [])
        {
            if (schema.Discriminator?.PropertyName is { } name && Target(kind) is { } target)
            {
                (target.Required ??= new HashSet<string>()).Add(name);
            }
        }

        return Task.CompletedTask;
    });

    private static OpenApiSchema? Target(IOpenApiSchema schema) =>
        schema as OpenApiSchema ?? (schema as OpenApiSchemaReference)?.RecursiveTarget;
}
