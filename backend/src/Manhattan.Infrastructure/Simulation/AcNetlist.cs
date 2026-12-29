using System.Globalization;
using System.Numerics;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>
/// The answer of circuits to a small signal in the words of ngspice, and the answers in ours. Every circuit is asked
/// twice: at the frequencies, and just above them.
/// </summary>
internal sealed class AcNetlist
{
    private const int CurvesPerCircuit = 2;

    /// <summary>
    /// So that rounding never leaves the last frequency out. All of them move a little with it, which a sharp resonance
    /// makes larger: so no more than it takes.
    /// </summary>
    private const double JustAbove = 1 + 1e-13;

    private readonly IReadOnlyList<Circuit> _circuits;
    private readonly Circuit _circuit;
    private readonly CircuitText _text;
    private readonly Excitation _excitation;

    public string Text { get; }

    public AcNetlist(IReadOnlyList<Circuit> circuits, Excitation excitation, FrequencyRange frequencies, Tolerances tolerances)
    {
        (_circuits, _circuit, _excitation) = (circuits, circuits[0], excitation);
        _text = new(_circuit);
        Text = Write(frequencies, tolerances);
    }

    private string Write(FrequencyRange frequencies, Tolerances tolerances)
    {
        var line = _text.Line;
        _text.AddElements(_excitation);

        // With the operating point that it starts from itself, and not one that is solved once more.
        line($".options {CircuitText.Options(tolerances, _circuit)} keepopinfo");
        line($".save {string.Join(' ', _text.Nodes.Select(node => $"v({node})").Concat(Currents()))}");
        _text.StartCommands();
        var values = frequencies.Values;
        foreach (var (k, circuit) in _circuits.Index())
        {
            if (k > 0)
            {
                _text.AddChanges(_circuits[k - 1], circuit);
            }

            line($"alter v{CircuitText.Mark} = {k}");
            foreach (var (curve, factor) in new[] { 1, 1 + AcSolution.Distance }.Index())
            {
                line($"alter @v{CircuitText.Mark}[acmag] = {(k * CurvesPerCircuit) + curve}");
                line($"ac {(frequencies.IsLogarithmic ? "dec" : "lin")} {frequencies.Points} {values[0] * factor:R} {values[^1] * factor * JustAbove:R}");
                line($"write /dev/stdout");
                if (curve == 0)
                {
                    line($"setplot previous\nwrite /dev/stdout");
                }

                // Without the answer before it, so that this can never be written twice when there is no new one.
                line($"destroy all");
            }
        }

        return _text.End();
    }

    private IEnumerable<string> Currents() =>
    [
        .. _text.SupplyCurrents(),
        .. _circuit.Elements.Index().SelectMany(element => element.Item switch
        {
            Inductor => [$"i(l{element.Index})"],
            Diode => [$"i(vd{element.Index})"],
            Transistor => new[] { $"i(vc{element.Index})", $"i(vb{element.Index})", $"i(ve{element.Index})" },
            _ => [],
        }),
    ];

    /// <returns>For each circuit, or null where something is missing. Whether the values are right is not looked at.</returns>
    public AcSolution?[] ReadSolutions(string output)
    {
        var simulator = CircuitText.SimulatorIn(output);
        var atRest = new Solution?[_circuits.Count];
        var curves = new AcWaves?[_circuits.Count * CurvesPerCircuit];
        foreach (var plot in RawPlot.ReadAll(output))
        {
            var values = new PlotValues(plot);
            if (plot.Name == "AC Operating Point" && values.CircuitIn(atRest.Length) is { } circuit)
            {
                var solution = _text.SolutionOf(
                    _circuits[circuit], values, simulator, k => Meter(values, "d", k), k => new(Meter(values, "c", k), Meter(values, "b", k), Meter(values, "e", k)));
                atRest[circuit] = values.IsComplete && values.IsFinite ? solution : null;
            }
            else if (plot.Name == "AC Analysis" && values.CircuitIn(curves.Length) is { } curve)
            {
                var waves = WavesOf(values);
                curves[curve] = values.IsComplete ? waves : null;
            }
        }

        return
        [
            .. atRest.Index().Select(circuit =>
                circuit.Item is { } rest
                && curves[circuit.Index * CurvesPerCircuit] is { } waves
                && curves[(circuit.Index * CurvesPerCircuit) + 1] is { } beside
                    ? new AcSolution(rest, waves, beside)
                    : null),
        ];
    }

    private AcWaves WavesOf(PlotValues values)
    {
        var hertz = Array.ConvertAll(values.All("frequency"), value => value.Real);
        return new(
            hertz,
            _text.WavesOfNets(values, hertz.Length),
            _text.BySupply((supply, names) => supply.Kind == SupplyKind.Voltage
                ? Array.ConvertAll(values.All(names), Complex.Negate)
                : [.. Enumerable.Repeat(_excitation.SignalOf(supply), hertz.Length)]),
            _text.ByName<Diode, Complex[]>(k => WavesOfMeter(values, "d", k)),
            _text.ByName<Transistor, TransistorWaves>(k =>
                new(WavesOfMeter(values, "c", k), WavesOfMeter(values, "b", k), WavesOfMeter(values, "e", k))));
    }

    private static double Meter(PlotValues values, string terminal, int k) => values.Real(NamesOfMeter(terminal, k));

    private static Complex[] WavesOfMeter(PlotValues values, string terminal, int k) => values.All(NamesOfMeter(terminal, k));

    private static string[] NamesOfMeter(string terminal, int k)
    {
        var number = k.ToString(CultureInfo.InvariantCulture);
        return [$"i(v{terminal}{number})", $"v{terminal}{number}#branch"];
    }
}
