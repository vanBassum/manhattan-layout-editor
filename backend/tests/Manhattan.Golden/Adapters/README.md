# Adapters

One file per TS module, `<Module>Adapters.cs`, written by the package that ports the module (WP plan §3.3):

```csharp
namespace Manhattan.Golden.Adapters;

static class GeometryAdapters
{
    [GoldenFunction("geometry.unionOutline")]
    static JsonNode? UnionOutline(JsonArray args) => …;
}
```

An adapter takes the decoded arguments (`GoldenCodec.Decode`) and returns the C# result as JSON in the
editor's shape. A `DomainException` is the TS error; any other exception counts as a crash.
