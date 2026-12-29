namespace Manhattan.Domain.Simulation;

/// <summary>
/// The number of everything that instruments are set to. What a formula names is worked out before it, however long the
/// chain is. A setting without a value has a problem instead.
/// </summary>
internal sealed class BenchValues
{
    private readonly Dictionary<string, Setting> _settings;
    private readonly Dictionary<string, string> _units;
    private readonly Dictionary<string, double> _values = [];
    private readonly Dictionary<string, string> _problems = [];

    /// <param name="Name">What a formula calls it, such as "IB.Current".</param>
    /// <param name="Value">Does not count with a formula.</param>
    /// <param name="Needs">What has to have a value too before this has one, besides what its formula names.</param>
    private sealed record Setting(
        string Instrument, string Name, string Unit, double Value, string Formula, Func<double, bool> Accepts, params string[] Needs);

    /// <summary>The same bench with a number in place of every formula that has a value.</summary>
    public Bench Numbers { get; }

    /// <summary>Why settings have no value, each with the name of its instrument.</summary>
    public IEnumerable<(string Instrument, string Message)> Problems =>
        from setting in _settings.Values
        where _problems.ContainsKey(setting.Name)
        select (setting.Instrument, $"{setting.Name}: {_problems[setting.Name]}");

    public BenchValues(Bench bench)
    {
        _settings = SettingsOf(bench).ToDictionary(setting => setting.Name);
        _units = _settings.ToDictionary(setting => setting.Key, setting => setting.Value.Unit);
        foreach (var setting in _settings.Values)
        {
            WorkOut(setting, []);
        }

        Numbers = bench.WithNumbers(
            supply => supply with { Value = NumberOr(supply.Setting, supply.Value), Formula = "" },
            environment => new(NumberOr(BenchEnvironment.Setting, environment.Celsius)),
            sweeper => sweeper with
            {
                Start = NumberOr($"{sweeper.Name}.Start", sweeper.Start),
                End = NumberOr($"{sweeper.Name}.End", sweeper.End),
                Points = (int)NumberOr($"{sweeper.Name}.Points", sweeper.Points),
                Position = NumberOr(sweeper.Setting, sweeper.Start),
                StartFormula = "",
                EndFormula = "",
                PointsFormula = "",
            });
    }

    private double NumberOr(string setting, double other) => _values.GetValueOrDefault(setting, other);

    private static IEnumerable<Setting> SettingsOf(Bench bench) =>
    [
        .. bench.Supplies.Values.Select(supply => new Setting(
            supply.Name, supply.Setting, supply.Unit, supply.Value, supply.Formula, double.IsFinite)),
        .. bench.Environment is { } environment
            ? new[]
            {
                new Setting(
                    BenchEnvironment.Name, BenchEnvironment.Setting, "°C", environment.Celsius, environment.Formula, BenchEnvironment.CanBe),
            }
            : [],
        .. bench.Sweepers.Values.SelectMany(SettingsOf),
    ];

    /// <summary>The value of a sweeper is its start, as long as it is not somewhere in its range.</summary>
    private static IEnumerable<Setting> SettingsOf(Sweeper sweeper)
    {
        var (name, unit) = (sweeper.Name, sweeper.Unit);
        var start = new Setting(name, $"{name}.Start", unit, sweeper.Start, sweeper.StartFormula, double.IsFinite);
        var end = new Setting(name, $"{name}.End", unit, sweeper.End, sweeper.EndFormula, double.IsFinite);
        var points = new Setting(name, $"{name}.Points", "", sweeper.Points, sweeper.PointsFormula, Sweeper.CanHavePoints);

        // A series has as many points as it has values, so the number does not count then.
        Setting[] others = sweeper.Series is null ? [end, points] : [end];
        var value = sweeper.Position is { } position
            ? new Setting(name, sweeper.Setting, unit, position, "", double.IsFinite)
            : new Setting(name, sweeper.Setting, unit, sweeper.Start, start.Name, double.IsFinite, [.. others.Select(other => other.Name)]);
        return [value, start, .. others];
    }

    /// <param name="path">The settings that wait for this one, from the first on.</param>
    private void WorkOut(Setting setting, List<string> path)
    {
        var name = setting.Name;
        if (_values.ContainsKey(name) || _problems.ContainsKey(name))
        {
            return;
        }

        if (setting.Formula.Length == 0)
        {
            _values[name] = setting.Value;
            return;
        }

        try
        {
            var formula = InstrumentFormula.Parse(setting.Formula, _units, "setting");
            List<string> here = [.. path, name];
            foreach (var used in formula.Uses.Union(setting.Needs))
            {
                if (here.IndexOf(used) is >= 0 and var first)
                {
                    var circle = here[first..];
                    foreach (var each in circle)
                    {
                        _problems[each] = $"This goes round in a circle: {string.Join(" → ", circle.Append(used))}.";
                    }

                    return;
                }

                WorkOut(_settings[used], here);

                // It can turn out to be in a circle with what it uses.
                if (_problems.ContainsKey(name))
                {
                    return;
                }

                if (_problems.ContainsKey(used))
                {
                    throw new DomainException($"{used} has no value.");
                }
            }

            if (formula.ProblemIn(setting.Unit) is { } wrongUnit)
            {
                throw new DomainException(wrongUnit);
            }

            var value = formula.ValueIn(_values);
            _values[name] = !double.IsFinite(value) ? throw new DomainException("This has no value, as when it is divided by 0.")
                : setting.Accepts(value) ? value
                : throw new DomainException($"This gives {Quantity.Text(value, setting.Unit)}, which {name} cannot be set to.");
        }
        catch (DomainException problem)
        {
            _problems[name] = problem.Message;
        }
    }
}
