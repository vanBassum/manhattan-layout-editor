using Manhattan.Api.Interaction;
using Manhattan.Domain.Commands;
using Manhattan.Domain.Interaction;
using Manhattan.Domain.View;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Manhattan.Api.Contracts;

/// <summary>
/// Puts the contracts that no endpoint names yet into the OpenAPI document, so the frontend's types come
/// from one place (main plan §5): the command envelope, the view and the hub's messages (schema only).
/// </summary>
public sealed class ContractSchemas : IOpenApiDocumentTransformer
{
    static readonly Type[] Types =
    [
        typeof(CommandBatch),
        typeof(CommandResult),
        typeof(ProjectView),
        typeof(ViewDelta),
        typeof(DragSpec),
        typeof(DragModifiers),
        typeof(DragPreviewMessage),
        typeof(ProjectChangedMessage),
        typeof(SelectionArea),
        typeof(SelectInRectResult),
    ];

    // The id ASP.NET Core gives a named type's schema; it is how endpoints' schemas become components.
    const string SchemaIdKey = "x-schema-id";

    public async Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        foreach (var type in Types)
            AsReference(document, await context.GetOrCreateSchemaAsync(type, null, cancellationToken));
    }

    /// <summary>
    /// A schema from a document transformer comes back with every nested type written out in full. This
    /// moves each named type into the components, once, and points to it, as for an endpoint's schemas.
    /// </summary>
    static IOpenApiSchema AsReference(OpenApiDocument document, OpenApiSchema schema)
    {
        if (schema.Properties is { } properties)
            foreach (var name in properties.Keys.ToList())
                properties[name] = Referenced(document, properties[name])!;
        schema.Items = Referenced(document, schema.Items);
        schema.AdditionalProperties = Referenced(document, schema.AdditionalProperties);
        ReferenceAll(document, schema.AnyOf);
        ReferenceAll(document, schema.OneOf);
        ReferenceAll(document, schema.AllOf);

        if (schema.Metadata?.TryGetValue(SchemaIdKey, out var id) != true || id is not string { Length: > 0 } schemaId) return schema;
        document.Components ??= new OpenApiComponents();
        document.Components.Schemas ??= new Dictionary<string, IOpenApiSchema>(StringComparer.Ordinal);
        document.Components.Schemas.TryAdd(schemaId, schema);
        return new OpenApiSchemaReference(schemaId, document);
    }

    static void ReferenceAll(OpenApiDocument document, IList<IOpenApiSchema>? schemas)
    {
        if (schemas is null) return;
        for (var i = 0; i < schemas.Count; i++) schemas[i] = Referenced(document, schemas[i])!;
    }

    static IOpenApiSchema? Referenced(OpenApiDocument document, IOpenApiSchema? schema) =>
        schema is OpenApiSchema inline ? AsReference(document, inline) : schema;
}
