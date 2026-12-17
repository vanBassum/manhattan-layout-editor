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
        string.Create(CultureInfo.InvariantCulture, $"{part.Key} {limit.Kind} {limit.Max:R} {limit.At} {limit.Pulse}")));

    /// <param name="solution">The answer for that circuit, after it was checked.</param>
    /// <returns>For every limit that is known. A circuit at rest has no pulses, so it says nothing about a peak.</returns>
    public IReadOnlyList<LimitCheck> Check(Circuit circuit, Solution solution) =>
    [
        .. from elements in circuit.Elements.GroupBy(element => element.Part)
           where _limits.Contains(elements.Key)
           let loads = LoadsOf([.. elements], State.Of(solution)).ToLookup(load => load.Kind)
           from limit in _limits[elements.Key]
           where LimitKinds.ContinuousOf(limit.Kind) is null
           let load = loads[limit.Kind].MaxBy(load => load.ActualAt(0))
           let verdict = limit.Judge(load.ActualAt(0), circuit.Temperature)
           select new LimitCheck(
               elements.Key,
               limit.Kind,
               LimitKinds.UnitOf(limit.Kind),
               load.Reading,
               OperatingPointReadings.Short(load.ActualAt(0)),
               OperatingPointReadings.Short(verdict.Allowed),
               verdict.Allowed > 0 ? Math.Round(load.ActualAt(0) / verdict.Allowed, 4) : null,
               verdict.Outcome,
               verdict.Doubt),
    ];

    /// <param name="solution">The answer for that circuit, after it was checked.</param>
    /// <param name="first">The first step that is looked at.</param>
    /// <returns>For every limit that is known.</returns>
    public IEnumerable<CourseCheck> Check(DrivenCircuit driven, TransientSolution solution, int first)
    {
        var (state, cycle) = (State.Of(solution), driven.CycleIn(solution.Seconds[^1]));
        return from elements in driven.Circuit.Elements.GroupBy(element => element.Part)
               where _limits.Contains(elements.Key)
               let courses = LoadsOf([.. elements], state).ToLookup(load => load.Kind, load => (load.Reading, Course: CourseOf(load)))
               from limit in _limits[elements.Key]
               let continuous = LimitKinds.ContinuousOf(limit.Kind)
               select courses[continuous ?? limit.Kind]
                   .Select(load => new CourseCheck(
                       elements.Key,
                       limit.Kind,
                       load.Reading,
                       load.Course,
                       limit.Judge(load.Course, driven.Circuit.Temperature, _limits[elements.Key].FirstOrDefault(other => other.Kind == continuous))))
                   .MaxBy(check => (check.Verdict.Outcome switch { LimitOutcome.Exceeded => 2, LimitOutcome.Unknown => 1, _ => 0 }, check.Verdict.Actual));

        LoadCourse CourseOf(Load load) =>
            new(solution.Seconds, [.. Enumerable.Range(0, solution.Seconds.Length).Select(load.Amount)], load.IsEitherWay, first, cycle);
    }

    public LimitSummary Summarize(IReadOnlyList<LimitCheck> checks) => new(
        [.. checks.Where(check => check.Outcome == LimitOutcome.Exceeded)],
        [.. checks.Where(check => check.Outcome == LimitOutcome.Unknown)],
        Coverage);

    /// <summary>The voltages and the currents of a circuit, at every step that was measured. At rest there is one.</summary>
    private sealed record State(
        Func<string, Func<int, double>> Volts, Func<string, Func<int, double>> DiodeAmps, Func<string, (Func<int, double> Collector, Func<int, double> Base)> TransistorAmps)
    {
        public static State Of(Solution solution) => new(
            net => Always(solution.Volts[net]),
            name => Always(solution.DiodeAmps[name]),
            name => (Always(solution.TransistorAmps[name].Collector), Always(solution.TransistorAmps[name].Base)));

        public static State Of(TransientSolution solution) => new(
            net => At(solution.Volts[net]),
            name => At(solution.DiodeAmps[name]),
            name => (At(solution.TransistorAmps[name].Collector), At(solution.TransistorAmps[name].Base)));

        private static Func<int, double> Always(double value) => _ => value;

        private static Func<int, double> At(double[] values) => k => values[k];
    }

    /// <param name="Amount">How much there is at every step. Above 0 it goes the way that the limit is about.</param>
    /// <param name="IsEitherWay">Whether it counts just as much the other way.</param>
    private readonly record struct Load(LimitKind Kind, Func<int, double> Amount, bool IsEitherWay, string? Reading)
    {
        public double ActualAt(int k) => IsEitherWay ? Math.Abs(Amount(k)) : Math.Max(0, Amount(k));
    }

    /// <param name="elements">Of one part: two for a trimmer, and one for any other.</param>
    /// <returns>Of one kind there can be more, each for a part of the track of a trimmer: then the worst counts.</returns>
    private Load[] LoadsOf(CircuitElement[] elements, State state)
    {
        Func<int, double> Between(Terminal from, Terminal to)
        {
            var (a, b) = (state.Volts(from.Net), state.Volts(to.Net));
            return k => a(k) - b(k);
        }

        var name = elements[0].Part;
        switch (elements)
        {
            case [Resistor first, Resistor second]:
                return OfTrimmer(Between(first.From, first.To), Between(second.From, second.To), first.Ohms, second.Ohms);
            case [Resistor resistor]:
                var across = Between(resistor.From, resistor.To);
                return
                [
                    new(LimitKind.Voltage, across, true, $"V({name})"),
                    new(LimitKind.Power, k => across(k) * across(k) / resistor.Ohms, false, $"P({name})"),
                ];
            case [Capacitor capacitor]:
                var charged = _plusPins.Contains(capacitor.To.Pin)
                    ? Between(capacitor.To, capacitor.From)
                    : Between(capacitor.From, capacitor.To);
                return
                [
                    new(LimitKind.Voltage, charged, true, $"V({name})"),
                    new(LimitKind.ReverseVoltage, k => -charged(k), false, $"V({name})"),
                ];
            case [Diode diode]:
                var (volts, amps) = (Between(diode.Anode, diode.Cathode), state.DiodeAmps(diode.Name));
                return
                [
                    new(LimitKind.ReverseVoltage, k => -volts(k), false, $"V({name})"),
                    new(LimitKind.ForwardCurrent, amps, false, $"I({name})"),
                    new(LimitKind.Power, k => volts(k) * amps(k), false, $"P({name})"),
                ];
            case [Transistor transistor]:
                var (collector, @base) = state.TransistorAmps(transistor.Name);
                return OfTransistor(
                    transistor,
                    collector,
                    @base,
                    vce: Between(transistor.Collector, transistor.Emitter),
                    vbe: Between(transistor.Base, transistor.Emitter));
            default:
                throw new ArgumentOutOfRangeException(nameof(elements), $"{name} is nothing that has limits.");
        }
    }

    private static Load[] OfTransistor(
        Transistor transistor, Func<int, double> collector, Func<int, double> @base, Func<int, double> vce, Func<int, double> vbe)
    {
        var name = transistor.Name;
        var sign = transistor.Model.Kind == ModelKind.Pnp ? -1 : 1;
        return
        [
            new(LimitKind.CollectorEmitterVoltage, k => sign * vce(k), false, $"Vce({name})"),
            new(LimitKind.CollectorBaseVoltage, k => sign * (vce(k) - vbe(k)), false, null),
            new(LimitKind.EmitterBaseVoltage, k => -sign * vbe(k), false, $"Vbe({name})"),
            new(LimitKind.CollectorCurrent, collector, true, $"Ic({name})"),
            new(LimitKind.BaseCurrent, @base, true, $"Ib({name})"),
            new(LimitKind.Power, k => (vce(k) * collector(k)) + (vbe(k) * @base(k)), false, $"P({name})"),
        ];
    }

    /// <summary>
    /// Half of the track can only lose half of the heat. So the power is that of the whole track with the current of the half
    /// that has the most.
    /// </summary>
    private static Load[] OfTrimmer(Func<int, double> firstVolts, Func<int, double> secondVolts, double firstOhms, double secondOhms)
    {
        double First(int k) => firstVolts(k) / firstOhms;
        double Second(int k) => secondVolts(k) / secondOhms;
        return
        [
            new(LimitKind.Power, k => First(k) * First(k) * (firstOhms + secondOhms), false, null),
            new(LimitKind.Power, k => Second(k) * Second(k) * (firstOhms + secondOhms), false, null),
            new(LimitKind.Voltage, firstVolts, true, null),
            new(LimitKind.Voltage, secondVolts, true, null),
            new(LimitKind.Voltage, k => firstVolts(k) + secondVolts(k), true, null),
            new(LimitKind.WiperCurrent, k => First(k) - Second(k), true, null),
        ];
    }
}
