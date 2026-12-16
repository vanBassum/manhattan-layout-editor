using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Manhattan.Application.Edits;

namespace Manhattan.Api;

/// <summary>
/// Says what is wrong with input that cannot be read, in the words of who sent it. The serializer speaks of our types, which
/// means nothing to the caller; what it knows about the place and the kind of mistake is used here.
/// </summary>
internal static partial class InputProblem
{
    /// <summary>Null for a failure that has nothing to do with the input.</summary>
    public static string? Explain(Exception problem) => problem switch
    {
        JsonException json => Place(json.Path) + Explain(json.Message, json.Path),
        NotSupportedException { Source: "System.Text.Json" } when PathPattern().Match(problem.Message).Groups[1].Value is var path =>
            $"{Place(path)}\"type\" is missing. {KnownEdits(path)}",
        ArgumentException when MissingParameter().Match(problem.Message) is { Success: true } missing =>
            $"The parameter \"{missing.Groups[1].Value}\" is missing.",
        _ => null,
    };

    /// <summary>What is not saved takes fewer of them.</summary>
    private static string KnownEdits(string? path) =>
        $"The types of edits are {string.Join(", ", IsUnsaved(path) ? CircuitEdit.Types : DesignEdit.Types)}.";

    private static bool IsUnsaved(string? path) =>
        path is not null && (path.StartsWith("$.temporary", StringComparison.Ordinal) || path.StartsWith("$.changes", StringComparison.Ordinal));

    private static string Place(string? path) => path is null or "" or "$" ? "" : $"At {path}: ";

    private static string Explain(string message, string? path)
    {
        if (UnknownField().Match(message) is { Success: true } unknown)
        {
            return $"There is no field \"{unknown.Groups[1].Value}\" here. The fields are {FieldsOf(unknown.Groups[2].Value)}.";
        }

        if (MissingFields().Match(message) is { Success: true } missing)
        {
            return $"A field is missing: {missing.Groups[1].Value}.";
        }

        if (UnknownType().Match(message) is { Success: true } type)
        {
            return $"There is no type \"{type.Groups[1].Value}\" here. {KnownEdits(path)}";
        }

        return NotConverted().Match(message) is { Success: true } expected
            ? $"This has to be {NameOf(expected.Groups[1].Value)}."
            : message.Split(" Path: ")[0];
    }

    private static string NameOf(string type)
    {
        var name = type.Replace("System.Nullable`1[", "", StringComparison.Ordinal).TrimEnd('.');
        if (name.EndsWith("[]", StringComparison.Ordinal) || name.StartsWith("System.Collections.", StringComparison.Ordinal))
        {
            return "a list";
        }

        name = name.TrimEnd(']');
        return name switch
        {
            "System.Int32" => "a whole number",
            "System.Double" => "a number",
            "System.String" => "a text",
            "System.Boolean" => "true or false",
            _ when FindType(name) is { IsEnum: true } choice =>
                $"one of {string.Join(", ", Enum.GetNames(choice).Select(JsonNamingPolicy.CamelCase.ConvertName))}",
            _ => "an object",
        };
    }

    private static string FieldsOf(string type) => string.Join(", ", FindType(type)?
        .GetProperties(BindingFlags.Public | BindingFlags.Instance)
        .Select(property => JsonNamingPolicy.CamelCase.ConvertName(property.Name)) ?? []);

    private static Type? FindType(string name) => AppDomain.CurrentDomain.GetAssemblies()
        .Where(assembly => assembly.GetName().Name?.StartsWith("Manhattan.", StringComparison.Ordinal) == true)
        .Select(assembly => assembly.GetType(name))
        .FirstOrDefault(type => type is not null);

    [GeneratedRegex(@"The JSON property '(.*)' could not be mapped to any \.NET member contained in type '(.*)'")]
    private static partial Regex UnknownField();

    [GeneratedRegex(@"was missing required properties including: (.*?)\.?( Path: .*)?$")]
    private static partial Regex MissingFields();

    [GeneratedRegex("unrecognized type discriminator id '(.*)'")]
    private static partial Regex UnknownType();

    [GeneratedRegex(@"could not be converted to (.*?)\.?( Path: .*)?$")]
    private static partial Regex NotConverted();

    [GeneratedRegex(@"Path: (\S+)")]
    private static partial Regex PathPattern();

    [GeneratedRegex("missing a value for the required parameter '(.*?)'")]
    private static partial Regex MissingParameter();
}
