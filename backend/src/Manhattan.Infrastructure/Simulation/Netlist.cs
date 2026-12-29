using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>The operating point of circuits in the words of ngspice, and the answers in ours.</summary>
internal sealed class Netlist
{
    private readonly IReadOnlyList<Circuit> _circuits;
    private readonly Circuit _circuit;
    private readonly CircuitText _text;

    public string Text { get; }

    public Netlist(IReadOnlyList<Circuit> circuits, Tolerances tolerances)
    {
        (_circuits, _circuit) = (circuits, circuits[0]);
        _text = new(_circuit);
        Text = Write(tolerances);
    }

    private string Write(Tolerances tolerances)
    {
        var line = _text.Line;
        _text.AddElements();
        line($".options {CircuitText.Options(tolerances, _circuit)}");
        line($".save all {string.Join(' ', _circuit.Elements.Index().SelectMany(element => element.Item switch
        {
            Diode => [$"@d{element.Index}[id]"],
            Transistor => new[] { $"@q{element.Index}[ic]", $"@q{element.Index}[ib]", $"@q{element.Index}[ie]" },
            _ => [],
        }))}");
        _text.StartCommands();
        foreach (var (k, circuit) in _circuits.Index())
        {
            if (k > 0)
            {
                _text.AddChanges(_circuits[k - 1], circuit);
            }

            // Without the answer before it, so that this can never be written twice when there is no new one.
            line($"alter v{CircuitText.Mark} = {k}\nop\nwrite /dev/stdout\ndestroy all");
        }

        return _text.End();
    }

    /// <returns>For each circuit, or null where there is no complete answer, whatever else the output says.</returns>
    public Solution?[] ReadSolutions(string output)
    {
        var simulator = CircuitText.SimulatorIn(output);
        var solutions = new Solution?[_circuits.Count];
        foreach (var plot in RawPlot.ReadAll(output).Where(plot => plot.Name == "Operating Point"))
        {
            var values = new PlotValues(plot);
            if (values.CircuitIn(solutions.Length) is { } k)
            {
                solutions[k] = ReadSolution(_circuits[k], values, simulator);
            }
        }

        return solutions;
    }

    /// <returns>Null when something is missing in it.</returns>
    private Solution? ReadSolution(Circuit circuit, PlotValues values, string simulator)
    {
        var solution = _text.SolutionOf(
            circuit,
            values,
            simulator,
            k => values.Real($"i(@d{k}[id])", $"@d{k}[id]"),
            k => new(Terminal(k, "ic"), Terminal(k, "ib"), Terminal(k, "ie")));
        return values.IsComplete && values.IsFinite ? solution : null;

        double Terminal(int k, string terminal) => values.Real($"i(@q{k}[{terminal}])", $"@q{k}[{terminal}]");
    }
}
