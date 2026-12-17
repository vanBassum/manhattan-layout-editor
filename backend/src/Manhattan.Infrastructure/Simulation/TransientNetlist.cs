using System.Globalization;
using System.Text.RegularExpressions;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>What circuits do over the time in the words of ngspice, and the answers in ours.</summary>
internal sealed partial class TransientNetlist
{
    private readonly IReadOnlyList<DrivenCircuit> _circuits;
    private readonly Circuit _circuit;
    private readonly CircuitText _text;
    private readonly HashSet<string> _asked;

    public string Text { get; }

    public TransientNetlist(IReadOnlyList<DrivenCircuit> circuits, TransientRequest request)
    {
        (_circuits, _circuit) = (circuits, circuits[0].Circuit);
        _text = new(_circuit);
        _asked =
        [
            .. request.Only
                ?? _circuit.Nets.Concat(_circuit.Sources.Select(source => source.Net)).Concat(_circuit.Elements.Select(element => element.Name)),
        ];
        Text = Write(request);
    }

    private string Write(TransientRequest request)
    {
        var line = _text.Line;
        _text.AddElements(_circuits[0], request.Stop);
        line($".options {CircuitText.Options(request.Tolerances, _circuit)}{(request.Method == IntegrationMethod.Gear ? " method=gear" : "")}");
        line($".save {string.Join(' ', _circuit.Nets.Where(_asked.Contains).Select(_text.NodeOf).Append(CircuitText.Mark).Select(node => $"v({node})").Concat(Currents()))}");
        _text.StartCommands(isBinary: true);
        foreach (var (k, circuit) in _circuits.Index())
        {
            if (k > 0)
            {
                _text.AddChanges(_circuits[k - 1].Circuit, circuit.Circuit);
                _text.AddChangedSignals(_circuits[k - 1], circuit, request.Stop);
            }

            // The first number would be the step of a table with equal steps. All steps are taken as they are here.
            line($"alter v{CircuitText.Mark} = {k}\ntran {request.MaxStep:R} {request.Stop:R} 0 {request.MaxStep:R}\nwrite /dev/stdout\ndestroy all");
        }

        return _text.End();
    }

    private IEnumerable<string> Currents() =>
    [
        .. _circuit.Sources.Index().Where(source => _asked.Contains(source.Item.Net)).Select(source => $"i(v{source.Index})"),
        .. _circuit.Elements.Index().Where(element => _asked.Contains(element.Item.Name)).SelectMany(element => element.Item switch
        {
            Capacitor => [$"@c{element.Index}[i]"],
            Inductor => [$"i(l{element.Index})"],
            Diode => [$"i(vd{element.Index})"],
            Transistor => new[] { $"i(vc{element.Index})", $"i(vb{element.Index})", $"i(ve{element.Index})" },
            _ => [],
        }),
    ];

    /// <summary>The number of the circuit that a table is for, with what is in it. Null when it is not complete.</summary>
    public (int Circuit, TransientSolution Solution)? SolutionOf(BinaryPlot plot)
    {
        if (plot.Name != "Transient Analysis" || !plot.Values.TryGetValue("time", out var seconds))
        {
            return null;
        }

        var isComplete = true;
        double[] All(params string[] names)
        {
            if (Array.Find(names, plot.Values.ContainsKey) is { } name)
            {
                return plot.Values[name];
            }

            isComplete = false;
            return [];
        }

        double[] Meter(string terminal, int k) => All($"i(v{terminal}{Number(k)})", $"v{terminal}{Number(k)}#branch");
        IReadOnlyDictionary<string, TValue> Asked<TElement, TValue>(Func<int, TValue> valueOf)
            where TElement : CircuitElement => _text.ByName<TElement, TValue>(valueOf, _asked.Contains);

        var mark = All($"v({CircuitText.Mark})", CircuitText.Mark);
        var solution = new TransientSolution(
            "",
            seconds,
            _circuit.Nets.Where(_asked.Contains).ToDictionary(net => net, net => All($"v({_text.NodeOf(net)})", _text.NodeOf(net)))
                .Append(new(Circuit.Ground, new double[seconds.Length])).ToDictionary(),

            // ngspice counts the current into a source.
            _circuit.Sources.Index().Where(source => _asked.Contains(source.Item.Net)).ToDictionary(
                source => source.Item.Net, source => Array.ConvertAll(All($"i(v{Number(source.Index)})", $"v{Number(source.Index)}#branch"), amps => -amps)),
            Asked<Diode, double[]>(k => Meter("d", k)),
            Asked<Transistor, TransistorCurves>(k => new(Meter("c", k), Meter("b", k), Meter("e", k))),
            Asked<Inductor, double[]>(k => All($"i(l{Number(k)})", $"l{Number(k)}#branch")),
            Asked<Capacitor, double[]>(k => All($"i(@c{Number(k)}[i])", $"@c{Number(k)}[i]")));
        return isComplete && mark is [var number, ..] && number >= 0 && number < _circuits.Count ? ((int)Math.Round(number), solution) : null;
    }

    /// <summary>Where every analysis that ngspice gave up could not go on, in their order. Null when it does not say.</summary>
    public IReadOnlyList<string?> TroublesIn(string messages) =>
    [
        .. AbortPattern().Matches(messages).Select(abort =>
            abort.Groups["node"] is { Success: true } node ? _text.PlaceOfNode(node.Value)
            : abort.Groups["part"] is { Success: true } part ? _text.PlaceOfPart(part.Value)
            : null),
    ];

    private static string Number(int k) => k.ToString(CultureInfo.InvariantCulture);

    [GeneratedRegex("""doAnalyses: .*?(?:trouble with (?:node "(?<node>[^"]+)"|\S*instance (?<part>\S+))|\n|$)""", RegexOptions.CultureInvariant)]
    private static partial Regex AbortPattern();
}
