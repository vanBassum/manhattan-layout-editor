using System.Collections.Immutable;
using System.Globalization;

namespace Manhattan.Domain.Library;

/// <summary>
/// The components every design can start from. A design copies what it uses, so a later change here leaves existing
/// designs as they are.
/// </summary>
public static class BuiltInLibrary
{
    private const string GenericPrefix = "generic-";
    private const int MaxGenericPins = 64;

    private static readonly ImmutableSortedDictionary<string, ComponentDefinition> Known = All()
        .ToImmutableSortedDictionary(definition => definition.Id, definition => definition, NaturalOrder.Comparer);

    /// <summary>All but the generic ones: there is a "generic-N" for every number of pins.</summary>
    public static IEnumerable<ComponentDefinition> Definitions => Known.Values;

    public static ComponentDefinition? Find(string id)
    {
        if (Known.TryGetValue(id, out var definition))
        {
            return definition;
        }

        return id.StartsWith(GenericPrefix, StringComparison.Ordinal)
            && int.TryParse(id[GenericPrefix.Length..], NumberStyles.None, CultureInfo.InvariantCulture, out var pinCount)
            && pinCount is > 0 and <= MaxGenericPins
            ? Generic(pinCount)
            : null;
    }

    private static IEnumerable<ComponentDefinition> All()
    {
        string[] two = ["1", "2"];
        string[] three = ["1", "2", "3"];

        yield return new("resistor", "Resistor", [new("1"), new("2")], SymbolTemplates.Resistor("1", "2"),
        [
            FootprintTemplates.Axial("Axial-10.16", two, 6.3, 2.3, holeSpacing: 10.16),
            FootprintTemplates.Axial("Axial-7.62", two, 6.3, 2.3, holeSpacing: 7.62),
            FootprintTemplates.Chip("1206", two, 3.2, 1.6),
            FootprintTemplates.Chip("0805", two, 2, 1.25),
            FootprintTemplates.Chip("0603", two, 1.6, 0.8),
        ], Behavior.Resistor);
        yield return new("trimmer", "Trimmer", [new("1"), new("2", "W"), new("3")], SymbolTemplates.Trimmer("1", "2", "3"),
            [FootprintTemplates.Trimmer("3296W", three)], Behavior.Trimmer);
        yield return new("capacitor", "Capacitor", [new("1"), new("2")], SymbolTemplates.Capacitor("1", "2"),
        [
            FootprintTemplates.Box("Box-5.00", two, 5.5, 2.5, pitch: 5),
            FootprintTemplates.Chip("1206", two, 3.2, 1.6),
            FootprintTemplates.Chip("0805", two, 2, 1.25),
        ], Behavior.Capacitor);
        yield return new("electrolytic", "Electrolytic capacitor", [new("1", "+"), new("2", "-")],
            SymbolTemplates.Electrolytic("1", "2"),
            [FootprintTemplates.Can("Can-5.0", two, 5, pitch: 2), FootprintTemplates.Can("Can-6.3", two, 6.3, pitch: 2.5)],
            Behavior.Capacitor);
        yield return new("inductor", "Inductor", [new("1"), new("2")], SymbolTemplates.Inductor("1", "2"),
        [
            FootprintTemplates.Axial("Axial-10.16", two, 6.3, 2.3, holeSpacing: 10.16),
            FootprintTemplates.Can("Can-8.0", two, 8, pitch: 5),
            FootprintTemplates.Chip("1206", two, 3.2, 1.6),
        ], Behavior.Inductor);
        yield return new("diode", "Diode", [new("1", "K"), new("2", "A")], SymbolTemplates.Diode("1", "2"),
        [
            FootprintTemplates.Axial("DO-35", two, 3.8, 1.9, holeSpacing: 7.62),
            FootprintTemplates.Axial("DO-41", two, 5.2, 2.7, holeSpacing: 10.16),
            FootprintTemplates.Chip("SOD-123", two, 2.7, 1.6),
        ], Behavior.Diode);
        yield return new("led", "LED", [new("1", "K"), new("2", "A")], SymbolTemplates.Led("1", "2"),
            [FootprintTemplates.Can("LED-5mm", two, 5, pitch: 2.54), FootprintTemplates.Chip("1206", two, 3.2, 1.6)],
            Behavior.Diode);
        yield return new("current-source", "Ideal current source", [new("1"), new("2")],
            SymbolTemplates.CurrentSource("1", "2"), [], Behavior.CurrentSource);

        // Which pin is which differs per type and package, so there is one for every order.
        foreach (var order in new[] { "CBE", "ECB", "EBC", "BEC", "BCE", "CEB" })
        {
            yield return Transistor(order, pnp: false);
            yield return Transistor(order, pnp: true);
        }
    }

    private static ComponentDefinition Transistor(string order, bool pnp)
    {
        string NumberOf(char role) => (order.IndexOf(role, StringComparison.Ordinal) + 1).ToString(CultureInfo.InvariantCulture);
        var type = pnp ? "PNP" : "NPN";
        string[] numbers = ["1", "2", "3"];
        return new(
            $"{type}-{order}".ToLowerInvariant(),
            $"{type} transistor ({string.Join(' ', order.AsEnumerable())})",
            [.. order.Select((role, k) => new PinDefinition(numbers[k], role.ToString()))],
            SymbolTemplates.Transistor(NumberOf('B'), NumberOf('C'), NumberOf('E'), pnp),
            [
                FootprintTemplates.To92("TO-92", numbers),
                FootprintTemplates.PowerTab("TO-126", numbers, 7.6, 2.7, pitch: 2.3),
                FootprintTemplates.PowerTab("TO-220", numbers, 10, 4.5, pitch: 2.54),
                FootprintTemplates.Sot23("SOT-23", numbers),
            ],
            pnp ? Behavior.Pnp : Behavior.Npn);
    }

    private static ComponentDefinition Generic(int pinCount)
    {
        string[] numbers = [.. Enumerable.Range(1, pinCount).Select(k => k.ToString(CultureInfo.InvariantCulture))];
        var row = FootprintTemplates.Row($"Row-{pinCount}", numbers);
        return new(
            $"{GenericPrefix}{pinCount}",
            $"Generic {pinCount}-pin component",
            [.. numbers.Select(number => new PinDefinition(number))],
            SymbolTemplates.Generic(numbers),
            pinCount >= 4 && pinCount % 2 == 0 ? [FootprintTemplates.Dip($"DIP-{pinCount}", numbers), row] : [row]);
    }
}
