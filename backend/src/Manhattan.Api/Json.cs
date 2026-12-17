using System.Text.Json;
using System.Text.Json.Serialization;

namespace Manhattan.Api;

/// <summary>How everything that goes in and out is written, for HTTP and MCP alike.</summary>
internal static class Json
{
    public static void Configure(JsonSerializerOptions options)
    {
        // A number is always a JSON number, so the generated client says number and not number | string.
        options.NumberHandling = JsonNumberHandling.Strict;
        options.Converters.Insert(0, new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
        options.RespectNullableAnnotations = true;

        // A field that is left out is an error, unless it has a default.
        options.RespectRequiredConstructorParameters = true;

        // A field with a wrong name is an error, and not silently left out.
        options.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow;
        options.AllowOutOfOrderMetadataProperties = true;
    }
}
