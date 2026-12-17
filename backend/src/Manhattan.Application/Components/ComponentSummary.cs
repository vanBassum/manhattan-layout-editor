using System.ComponentModel;
using Manhattan.Domain.Library;

namespace Manhattan.Application.Components;

/// <summary>What is needed to use a component, without how it is drawn.</summary>
public sealed record ComponentSummary(
    string Id,
    string Name,
    [property: Description("True when the project has its own copy, which add_part then uses.")] bool InProject,
    [property: Description("With their place in the unturned symbol.")] IReadOnlyList<ComponentPin> Pins,
    [property: Description("When there is more than one, each part needs a choice.")] IReadOnlyList<string> Footprints)
{
    internal static ComponentSummary Of(ComponentDefinition definition, bool inProject) => new(
        definition.Id,
        definition.Name,
        inProject,
        ComponentPin.Of(definition),
        [.. definition.Footprints.Select(footprint => footprint.Name)]);
}
