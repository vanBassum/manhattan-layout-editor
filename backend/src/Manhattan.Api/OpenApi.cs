using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Manhattan.Api;

internal static class OpenApi
{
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
