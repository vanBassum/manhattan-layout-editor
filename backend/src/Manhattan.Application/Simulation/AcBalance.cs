using System.Numerics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>
/// The net and the frequency at which an answer to a small signal is the most wrong, as <see cref="CurrentBalance"/> is
/// for a circuit at rest. The currents have a phase here, and all of it has to add up.
/// </summary>
/// <param name="Rest">What is left of the sum, in A.</param>
/// <param name="Allowed">How much that may be.</param>
public sealed record AcBalance(string Net, double Hertz, double Rest, double Allowed)
{
    /// <summary>Of the largest current on the net.</summary>
    private const double AllowedPart = 1e-6;

    /// <summary>
    /// How far a voltage can be off by rounding, as a part of it. A good conductor makes a lot of current of that, such as an
    /// inductor at a low frequency.
    /// </summary>
    private const double Rounding = 1e-14;

    /// <summary>Of the largest current anywhere. What is below it is no signal.</summary>
    private const double Silence = 1e-15;

    public bool IsRight => Rest <= Allowed;

    internal double PartOfAllowed => Allowed > 0 ? Rest / Allowed : Rest > 0 ? double.PositiveInfinity : 0;

    internal static AcBalance WorstOf(Circuit circuit, Excitation excitation, AcWaves waves)
    {
        var count = waves.Hertz.Count;
        var nets = circuit.Nets.Append(Circuit.Ground).ToDictionary(net => net, _ => new Sum(count));
        foreach (var source in circuit.Sources)
        {
            nets[source.Net].Add(waves.SourceAmps[source.Net], sign: -1);
        }

        foreach (var element in circuit.Elements)
        {
            if (element is Transistor transistor)
            {
                var amps = waves.TransistorAmps[transistor.Name];
                nets[transistor.Collector.Net].Add(amps.Collector, sign: 1);
                nets[transistor.Base.Net].Add(amps.Base, sign: 1);
                nets[transistor.Emitter.Net].Add(amps.Emitter, sign: 1);
                continue;
            }

            var (from, to) = EndsOf(element);
            var through = AcCurrents.Through(element, excitation, waves);
            nets[from.Net].Add(through, sign: 1);
            nets[to.Net].Add(through, sign: -1);
            for (var k = 0; k < count; k++)
            {
                if (AcCurrents.AdmittanceOf(element, waves.Hertz[k]) is { } admittance)
                {
                    var rounding = Rounding * admittance.Magnitude * (waves.Volts[from.Net][k].Magnitude + waves.Volts[to.Net][k].Magnitude);
                    nets[from.Net].Rounding[k] += rounding;
                    nets[to.Net].Rounding[k] += rounding;
                }
            }
        }

        var largest = Enumerable.Range(0, count).Select(k => nets.Values.Max(net => net.Largest[k])).ToArray();
        return (from net in nets
                where net.Key != Circuit.Ground // what flows into it comes from outside the circuit
                from k in Enumerable.Range(0, count)
                select new AcBalance(
                    net.Key,
                    waves.Hertz[k],
                    net.Value.Total[k].Magnitude,
                    (AllowedPart * net.Value.Largest[k]) + net.Value.Rounding[k] + (Silence * largest[k]))).MaxBy(balance => balance.PartOfAllowed)!;
    }

    private static (Terminal From, Terminal To) EndsOf(CircuitElement element) => element switch
    {
        Resistor resistor => (resistor.From, resistor.To),
        Capacitor capacitor => (capacitor.From, capacitor.To),
        Inductor inductor => (inductor.From, inductor.To),
        CurrentSource source => (source.From, source.To),
        Diode diode => (diode.Anode, diode.Cathode),

        // Left out it would also be left out of the balance, and then nobody would notice.
        _ => throw new ArgumentOutOfRangeException(nameof(element), $"It is not known between what {element.Name} is."),
    };

    private sealed class Sum(int count)
    {
        public Complex[] Total { get; } = new Complex[count];

        public double[] Largest { get; } = new double[count];

        public double[] Rounding { get; } = new double[count];

        public void Add(Complex[] amps, int sign)
        {
            for (var k = 0; k < Total.Length; k++)
            {
                Total[k] += sign * amps[k];
                Largest[k] = Math.Max(Largest[k], amps[k].Magnitude);
            }
        }
    }
}
