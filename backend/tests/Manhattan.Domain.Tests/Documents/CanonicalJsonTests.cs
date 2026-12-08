using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Domain.Documents;

namespace Manhattan.Domain.Tests.Documents;

/// <summary>
/// Reading and writing as JSON.parse and JSON.stringify(x, null, 2) do, checked on files the TS editor
/// wrote (CanonicalJsonCases/, from make-canonical-cases.mts) and on the edge cases of main plan §11.2.
/// </summary>
public class CanonicalJsonTests
{
    static string CasesDirectory => Path.Combine(AppContext.BaseDirectory, "Documents", "CanonicalJsonCases");

    static string Case(string name) => File.ReadAllText(Path.Combine(CasesDirectory, name));

    public static TheoryData<string> CaseFiles() => ["astable.json", "sziklai.json", "edge-cases.json"];

    [Theory]
    [MemberData(nameof(CaseFiles))]
    public void Writing_what_was_read_gives_the_same_bytes(string name)
    {
        var text = Case(name);
        Assert.Equal(text, CanonicalJson.Write(CanonicalJson.ReadRaw(text)));
    }

    [Theory]
    [InlineData("sziklai.json")]
    [InlineData("edge-cases.json")]
    public void A_project_in_the_canonical_key_order_round_trips_byte_for_byte(string name)
    {
        var text = Case(name);
        Assert.Equal(text, ProjectDocument.ToFile(ProjectDocument.FromFile(text)));
    }

    /// <summary>
    /// The editor writes a polygon's keys in the order its definition gives them, and the diode's polygon
    /// has points before fill. The canonical order is type, fill, points (the transistors, trimmers and LEDs),
    /// so astable.json only differs in that: a key-order difference, class 2 of §3.7.
    /// </summary>
    [Fact]
    public void A_project_with_a_points_first_polygon_differs_only_in_its_key_order()
    {
        var text = Case("astable.json");
        var written = ProjectDocument.ToFile(ProjectDocument.FromFile(text));

        Assert.NotEqual(text, written);
        Assert.Equal(CanonicalJson.Write(WithPolygonsFillFirst(CanonicalJson.ReadRaw(text))), written);
    }

    static JsonNode? WithPolygonsFillFirst(JsonNode? node)
    {
        switch (node)
        {
            case JsonObject obj when obj["type"]?.GetValue<string>() == "polygon":
                return new JsonObject { ["type"] = "polygon", ["fill"] = obj["fill"]!.DeepClone(), ["points"] = obj["points"]!.DeepClone() };
            case JsonObject obj:
                var copy = new JsonObject();
                foreach (var (key, value) in obj) copy[key] = WithPolygonsFillFirst(value);
                return copy;
            case JsonArray array:
                return new JsonArray([.. array.Select(WithPolygonsFillFirst)]);
            default:
                return node?.DeepClone();
        }
    }

    [Theory]
    [InlineData(0.0, "0")]
    [InlineData(1e-7, "1e-7")]
    [InlineData(0.000001, "0.000001")]
    [InlineData(1e21, "1e+21")]
    [InlineData(1e20, "100000000000000000000")]
    [InlineData(123456789012345680000.0, "123456789012345680000")]
    [InlineData(5e-324, "5e-324")]
    [InlineData(0.30000000000000004, "0.30000000000000004")]
    [InlineData(double.NaN, "null")]
    [InlineData(double.PositiveInfinity, "null")]
    public void Numbers_are_written_as_javascript_writes_them(double number, string expected)
    {
        Assert.Equal(expected, CanonicalJson.Write(JsonValue.Create(number)));
    }

    // Not an InlineData: xUnit takes -0.0 and 0.0 for the same data.
    [Fact]
    public void Minus_zero_is_written_as_zero()
    {
        Assert.Equal("0", CanonicalJson.Write(JsonValue.Create(-0.0)));
    }

    [Fact]
    public void Minus_zero_is_read_as_minus_zero()
    {
        var value = CanonicalJson.ReadRaw("[-0, 0, -0.0, 1e400, -1e400]")!.AsArray().Select(n => n!.GetValue<double>()).ToList();

        Assert.True(double.IsNegative(value[0]) && value[0] == 0);
        Assert.False(double.IsNegative(value[1]));
        Assert.True(double.IsNegative(value[2]) && value[2] == 0);
        Assert.Equal(double.PositiveInfinity, value[3]);
        Assert.Equal(double.NegativeInfinity, value[4]);
    }

    [Fact]
    public void A_repeated_key_keeps_its_first_place_and_takes_its_last_value()
    {
        var node = CanonicalJson.ReadRaw("""{"a":1,"b":2,"a":3}""");

        Assert.Equal("{\n  \"a\": 3,\n  \"b\": 2\n}", CanonicalJson.Write(node));
    }

    [Fact]
    public void Integer_keys_come_first_and_ascending_then_the_rest_in_insertion_order()
    {
        var node = CanonicalJson.ReadRaw("""{"b":0,"10":0,"2":0,"A1":0,"1":0,"01":0,"4294967295":0,"4294967294":0}""");

        var keys = node!.AsObject().Select(p => p.Key);
        Assert.Equal(["1", "2", "10", "4294967294", "b", "A1", "01", "4294967295"], keys);
    }

    [Fact]
    public void Empty_containers_and_nesting_are_written_as_json_stringify_does()
    {
        var node = CanonicalJson.ReadRaw("""{"a":[],"b":{},"c":[1,[true,false,null],{"d":"e"}]}""");

        const string expected = """
            {
              "a": [],
              "b": {},
              "c": [
                1,
                [
                  true,
                  false,
                  null
                ],
                {
                  "d": "e"
                }
              ]
            }
            """;
        Assert.Equal(expected.ReplaceLineEndings("\n"), CanonicalJson.Write(node));
    }

    [Fact]
    public void Strings_escape_only_what_json_stringify_escapes()
    {
        var loneHigh = (char)0xD800;
        var text = $"q\" b\\ \b\f\n\r\t {(char)1}{(char)0x1f} é {loneHigh} \U0001F600 /<>&'";

        Assert.Equal("\"q\\\" b\\\\ \\b\\f\\n\\r\\t \\u0001\\u001f é \\ud800 \U0001F600 /<>&'\"", CanonicalJson.Write(JsonValue.Create(text)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("{")]
    [InlineData("{} {}")]
    [InlineData("[1,]")]
    [InlineData("{'a':1}")]
    [InlineData("NaN")]
    public void Text_that_is_not_json_is_rejected(string text)
    {
        Assert.ThrowsAny<JsonException>(() => CanonicalJson.ReadRaw(text));
    }

    [Fact]
    public void A_file_without_a_project_is_not_a_project_file()
    {
        var error = Assert.ThrowsAny<JsonException>(() => ProjectDocument.FromFile("""{"format":"manhattan-layout-editor","version":10}"""));
        Assert.Equal("Not a Manhattan project file.", error.Message);
    }

    [Fact]
    public void A_project_file_has_no_trailing_newline()
    {
        var text = Case("sziklai.json");

        Assert.EndsWith("}", ProjectDocument.ToFile(ProjectDocument.FromFile(text)), StringComparison.Ordinal);
    }
}
