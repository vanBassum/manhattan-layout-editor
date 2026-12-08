using System.Text.RegularExpressions;
using Manhattan.Domain.Model;
using Manhattan.Domain.Numerics;

namespace Manhattan.Domain.Netlists;

/// <summary>
/// The netlist helpers both the PCB and the parts side use (netlist.ts). naturalCompare is
/// <see cref="Numerics.NaturalOrder"/>.
/// </summary>
public static partial class NetlistHelpers
{
    /// <summary>KiCad gives every unconnected pin its own "unconnected-..." net; those get no island.</summary>
    public static bool IsRealNet(string net) => net != "" && !net.StartsWith("unconnected-", StringComparison.Ordinal);

    /// <summary>The pins on each net, as "R1.2", in netlist order. Pins on no net are left out.</summary>
    public static OrderedDictionary<string, List<string>> PinsByNet(Netlist netlist)
    {
        var pins = new OrderedDictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var c in netlist.Components)
        {
            foreach (var p in c.Pins)
            {
                if (!IsRealNet(p.Net)) continue;
                if (!pins.TryGetValue(p.Net, out var onNet))
                {
                    onNet = [];
                    pins.Add(p.Net, onNet);
                }
                onNet.Add($"{c.Ref}.{p.Number}");
            }
        }
        return pins;
    }

    /// <summary>Names a ground net goes by; "0" is SPICE's.</summary>
    public static bool IsGroundNet(string net) => GroundNet().IsMatch(net);

    // As /^(...)$/i in JS: $ only at the very end, and case folding of ASCII letters only (main plan §11.2 #14).
    [GeneratedRegex(@"^(GND|AGND|DGND|PGND|VSS|0|0V|EARTH|GROUND)\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex GroundNet();

    /// <summary>
    /// The netlist with values filled in or corrected by ref, e.g. transistor types the export left out.
    /// A null ref reads as JS undefined, so its error says "undefined".
    /// </summary>
    public static Netlist WithValues(Netlist netlist, IReadOnlyList<RefValue>? values)
    {
        if (values is null) throw new DomainException("\"values\" must be an array");
        var refs = netlist.Components.Select(c => c.Ref).ToHashSet(StringComparer.Ordinal);
        var changed = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var item in values)
        {
            if (item.Ref is null || !refs.Contains(item.Ref)) throw new DomainException($"Unknown component \"{item.Ref ?? "undefined"}\"");
            if (item.Value is null) throw new DomainException($"{item.Ref}: value must be a string");
            changed[item.Ref] = JsString.Trim(item.Value);
        }
        return netlist with
        {
            Components = netlist.Components.Select(c => changed.TryGetValue(c.Ref, out var value) ? c with { Value = value } : c).ToList(),
        };
    }
}

/// <summary>A value for a part, as the set_values command and withValues take it; either field may be missing.</summary>
public sealed record RefValue(string? Ref, string? Value);
