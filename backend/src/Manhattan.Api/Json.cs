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
        options.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
        options.RespectNullableAnnotations = true;

        // A field with a wrong name is an error, and not silently left out.
        options.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow;
        options.AllowOutOfOrderMetadataProperties = true;
    }

    /// <summary>What is wrong with the input and where, without the names of our types.</summary>
    public static string Explain(JsonException problem)
    {
        var message = problem.Message.Split(" Path: ")[0];
        var type = message.IndexOf("Manhattan.", StringComparison.Ordinal);
        if (type >= 0)
        {
            var end = message.IndexOfAny(['\'', ' '], type);
            var name = end < 0 ? message[type..].TrimEnd('.') : message[type..end].TrimEnd('.');
            message = message.Replace(name, name[(name.LastIndexOf('.') + 1)..], StringComparison.Ordinal);
        }

        return string.IsNullOrEmpty(problem.Path) ? message : $"At {problem.Path}: {message}";
    }
}
