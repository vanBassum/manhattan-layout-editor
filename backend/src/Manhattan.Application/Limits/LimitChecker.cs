using System.Globalization;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Limits;

/// <summary>
/// Holds what the parts of a circuit have against what they can take. Every analysis uses this one. It takes the real
/// voltages and currents of a circuit: the amplitude of a small signal is none of those.
/// </summary>
internal sealed class LimitChecker
{
    private readonly ILookup<string, Limit> _limits;

    /// <summary>Of the capacitors that have one.</summary>
    private readonly HashSet<PinId> _plusPins;

    public LimitCoverage Coverage { get; }

    /// <param name="design">With the limits of its parts. Those stay the same when a sweep changes a value.</param>
    public LimitChecker(Design design)
    {
        var parts = design.Parts.Values.Where(part => LimitKinds.Of(part.Definition).Count > 0)
            .Select(part => (Part: part, Applied: design.LimitsOf(part))).ToList();
        _limits = parts.SelectMany(entry => entry.Applied.For(entry.Part).Select(limit => (entry.Part.Reference, limit)))
            .ToLookup(entry => entry.Reference, entry => entry.limit);
        _plusPins =
        [
            .. from entry in parts
               from pin in entry.Part.Definition.Pins
               where pin.Name == "+"
               select new PinId(entry.Part.Reference, pin.Number),
        ];
        Coverage = new(_limits.Count, parts.Count, [.. parts.Select(entry => entry.Applied.Warning).OfType<string>()]);
    }

    /// <summary>Everything that an outcome depends on, and that is not in the circuit.</summary>
    public IEnumerable<string> Inputs => _limits.SelectMany(part => part.Select(limit =>
        string.Create(CultureInfo.InvariantCulture, $"{part.Key} {limit.Kind} {limit.Max:R} {limit.At}")));

    /// <param name="solution">The answer for that circuit, after it was checked.</param>
    /// <returns>For every limit that is known.</returns>
    public IReadOnlyList<LimitCheck> Check(Circuit circuit, Solution solution) =>
    [
        .. from elements in circuit.Elements.GroupBy(element => element.Part)
           where _limits.Contains(elements.Key)
           let loads = LoadsOf([.. elements], solution)
           from limit in _limits[elements.Key]
           let load = loads[limit.Kind]
           let verdict = limit.Judge(load.Actual, circuit.Temperature)
           select new LimitCheck(
               elements.Key,
               limit.Kind,
               LimitKinds.UnitOf(limit.Kind),
               load.Reading,
               OperatingPointReadings.Short(load.Actual),
               OperatingPointReadings.Short(verdict.Allowed),
               verdict.Allowed > 0 ? Math.Round(load.Actual / verdict.Allowed, 4) : null,
               verdict.Outcome,
               verdict.Doubt),
    ];

    public LimitSummary Summarize(IReadOnlyList<LimitCheck> checks) => new(
        [.. checks.Where(check => check.Outcome == LimitOutcome.Exceeded)],
        [.. checks.Where(check => check.Outcome == LimitOutcome.Unknown)],
        Coverage);

    /// <param name="Actual">How much there is in the direction that the limit is about, so never below 0.</param>
    private readonly record struct Load(double Actual, string? Reading);

    /// <param name="elements">Of one part: two for a trimmer, and one for any other.</param>
    private Dictionary<LimitKind, Load> LoadsOf(CircuitElement[] elements, Solution solution)
    {
        double Between(Terminal from, Terminal to) => solution.Volts[from.Net] - solution.Volts[to.Net];
        var name = elements[0].Part;
        switch (elements)
        {
            case [Resistor first, Resistor second]:
                return OfTrimmer(Between(first.From, first.To), Between(second.From, second.To), first.Ohms, second.Ohms);
            case [Resistor resistor]:
                var across = Between(resistor.From, resistor.To);
                return new()
                {
                    [LimitKind.Voltage] = new(Math.Abs(across), $"V({name})"),
                    [LimitKind.Power] = new(across * across / resistor.Ohms, $"P({name})"),
                };
            case [Capacitor capacitor]:
                var charged = _plusPins.Contains(capacitor.To.Pin)
                    ? Between(capacitor.To, capacitor.From)
                    : Between(capacitor.From, capacitor.To);
                return new()
                {
                    [LimitKind.Voltage] = new(Math.Abs(charged), $"V({name})"),
                    [LimitKind.ReverseVoltage] = new(Math.Max(0, -charged), $"V({name})"),
                };
            case [Diode diode]:
                var (volts, amps) = (Between(diode.Anode, diode.Cathode), solution.DiodeAmps[diode.Name]);
                return new()
                {
                    [LimitKind.ReverseVoltage] = new(Math.Max(0, -volts), $"V({name})"),
                    [LimitKind.ForwardCurrent] = new(Math.Max(0, amps), $"I({name})"),
                    [LimitKind.Power] = new(Math.Abs(volts * amps), $"P({name})"),
                };
            case [Transistor transistor]:
                return OfTransistor(
                    transistor,
                    solution.TransistorAmps[transistor.Name],
                    vce: Between(transistor.Collector, transistor.Emitter),
                    vbe: Between(transistor.Base, transistor.Emitter));
            default:
                throw new ArgumentOutOfRangeException(nameof(elements), $"{name} is nothing that has limits.");
        }
    }

    private static Dictionary<LimitKind, Load> OfTransistor(Transistor transistor, TransistorAmps amps, double vce, double vbe)
    {
        var name = transistor.Name;
        var sign = transistor.Model.Kind == ModelKind.Pnp ? -1 : 1;
        return new()
        {
            [LimitKind.CollectorEmitterVoltage] = new(Math.Max(0, sign * vce), $"Vce({name})"),
            [LimitKind.CollectorBaseVoltage] = new(Math.Max(0, sign * (vce - vbe)), null),
            [LimitKind.EmitterBaseVoltage] = new(Math.Max(0, -sign * vbe), $"Vbe({name})"),
            [LimitKind.CollectorCurrent] = new(Math.Abs(amps.Collector), $"Ic({name})"),
            [LimitKind.BaseCurrent] = new(Math.Abs(amps.Base), $"Ib({name})"),
            [LimitKind.Power] = new(Math.Abs((vce * amps.Collector) + (vbe * amps.Base)), $"P({name})"),
        };
    }

    /// <summary>
    /// Half of the track can only lose half of the heat. So the power is that of the whole track with the current of the half
    /// that has the most.
    /// </summary>
    private static Dictionary<LimitKind, Load> OfTrimmer(double firstVolts, double secondVolts, double firstOhms, double secondOhms)
    {
        var (first, second) = (firstVolts / firstOhms, secondVolts / secondOhms);
        var most = Math.Max(Math.Abs(first), Math.Abs(second));
        return new()
        {
            [LimitKind.Power] = new(most * most * (firstOhms + secondOhms), null),
            [LimitKind.Voltage] = new(new[] { firstVolts, secondVolts, firstVolts + secondVolts }.Max(Math.Abs), null),
            [LimitKind.WiperCurrent] = new(Math.Abs(first - second), null),
        };
    }
}
