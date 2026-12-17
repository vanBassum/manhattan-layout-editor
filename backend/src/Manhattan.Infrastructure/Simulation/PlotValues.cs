using System.Numerics;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>Takes values out of a plot by their names, and remembers whether they were all there.</summary>
internal sealed class PlotValues(RawPlot plot)
{
    public bool IsComplete { get; private set; } = true;

    public bool IsFinite { get; private set; } = true;

    /// <summary>The number of the circuit that the plot is for. Null when it does not say one of them.</summary>
    public int? CircuitIn(int count)
    {
        var mark = Real($"v({CircuitText.Mark})", CircuitText.Mark);
        return IsComplete && mark >= 0 && mark < count ? (int)Math.Round(mark) : null;
    }

    /// <param name="names">How it can be called, as that depends on the version of ngspice.</param>
    public double Real(params string[] names)
    {
        var values = All(names);
        var value = values.Length > 0 ? values[0].Real : 0;
        IsFinite &= double.IsFinite(value);
        return value;
    }

    /// <inheritdoc cref="Real"/>
    public Complex[] All(params string[] names)
    {
        if (Array.Find(names, plot.Values.ContainsKey) is { } name)
        {
            return plot.Values[name];
        }

        IsComplete = false;
        return [];
    }
}
