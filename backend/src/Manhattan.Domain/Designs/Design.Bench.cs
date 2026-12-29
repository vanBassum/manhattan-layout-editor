using Manhattan.Domain.Library;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Designs;

public sealed partial record Design
{
    /// <summary>Puts a direct voltage between a net and ground.</summary>
    /// <param name="net">The name of a label, as other names change with the design.</param>
    /// <param name="volts">Null takes the source away.</param>
    public Design SetSource(string net, double? volts)
    {
        if (volts is null)
        {
            return Bench.Sources.ContainsKey(net)
                ? this with { Bench = Bench.WithSource(net, null) }
                : throw new DomainException($"There is no source on {net}.");
        }

        if (Schematics.NetLabel.IsGround(net))
        {
            throw new DomainException($"{net} is ground: every voltage is measured from there, so it cannot have a source.");
        }

        return Wiring.Labels.Any(label => label.Name == net)
            ? this with { Bench = Bench.WithSource(net, volts) }
            : throw new DomainException($"There is no net with the label \"{net}\". Put a label on the net first.");
    }

    /// <summary>Puts a supply on the bench, or changes the one with its name. It connects to nets by their labels.</summary>
    public Design SetSupply(Supply supply)
    {
        if (Parts.ContainsKey(supply.Name))
        {
            throw new DomainException($"{supply.Name} is a part of the schematic. Give the supply another name.");
        }

        if (Bench.Meters.ContainsKey(supply.Name))
        {
            throw new DomainException($"{supply.Name} is a meter on the bench. Give the supply another name.");
        }

        if (Bench.Plotters.ContainsKey(supply.Name))
        {
            throw new DomainException($"{supply.Name} is a plotter on the bench. Give the supply another name.");
        }

        if (Bench.Sweepers.ContainsKey(supply.Name))
        {
            throw new DomainException($"{supply.Name} is a sweeper on the bench. Give the supply another name.");
        }

        foreach (var net in new[] { supply.Positive, supply.Negative })
        {
            if (!Wiring.Labels.Any(label => label.Name == net))
            {
                throw new DomainException($"There is no terminal \"{net}\" to connect {supply.Name} to. Put a terminal on the net first.");
            }
        }

        return this with { Bench = Bench.WithSupply(supply) };
    }

    public Design RemoveSupply(string name) => Bench.Supplies.ContainsKey(name)
        ? this with { Bench = Bench.WithoutSupply(name) }
        : throw new DomainException($"There is no supply {name} on the bench.");

    /// <summary>Puts a meter on the bench, or changes the one with its name. It connects to nets by their labels.</summary>
    public Design SetMeter(Meter meter)
    {
        if (Parts.ContainsKey(meter.Name) || Bench.Supplies.ContainsKey(meter.Name) || Bench.Plotters.ContainsKey(meter.Name)
            || Bench.Sweepers.ContainsKey(meter.Name))
        {
            throw new DomainException($"{meter.Name} is already on the schematic or the bench. Give the meter another name.");
        }

        foreach (var net in new[] { meter.Positive, meter.Negative })
        {
            if (!Wiring.Labels.Any(label => label.Name == net))
            {
                throw new DomainException($"There is no terminal \"{net}\" to connect {meter.Name} to. Put a terminal on the net first.");
            }
        }

        return this with { Bench = Bench.WithMeter(meter) };
    }

    /// <summary>Puts a plotter on the bench, or changes the one with its name.</summary>
    public Design SetPlotter(Plotter plotter) =>
        Parts.ContainsKey(plotter.Name) || Bench.Supplies.ContainsKey(plotter.Name) || Bench.Meters.ContainsKey(plotter.Name)
            || Bench.Sweepers.ContainsKey(plotter.Name)
            ? throw new DomainException($"{plotter.Name} is already on the schematic or the bench. Give the plotter another name.")
            : this with { Bench = Bench.WithPlotter(plotter) };

    public Design RemovePlotter(string name) => Bench.Plotters.ContainsKey(name)
        ? this with { Bench = Bench.WithoutPlotter(name) }
        : throw new DomainException($"There is no plotter {name} on the bench.");

    /// <summary>
    /// Puts a sweeper on the bench, or changes the one with its name. There is one at most: how two would go through
    /// their ranges, together or one within the other, is not decided.
    /// </summary>
    public Design SetSweeper(Sweeper sweeper)
    {
        if (Parts.ContainsKey(sweeper.Name) || Bench.Supplies.ContainsKey(sweeper.Name) || Bench.Meters.ContainsKey(sweeper.Name)
            || Bench.Plotters.ContainsKey(sweeper.Name))
        {
            throw new DomainException($"{sweeper.Name} is already on the schematic or the bench. Give the sweeper another name.");
        }

        if (!Bench.Sweepers.IsEmpty && !Bench.Sweepers.ContainsKey(sweeper.Name))
        {
            throw new DomainException($"There is a sweeper on the bench already: {Bench.Sweepers.Keys.First()}. Only one is possible.");
        }

        return this with { Bench = Bench.WithSweeper(sweeper) };
    }

    public Design RemoveSweeper(string name) => Bench.Sweepers.ContainsKey(name)
        ? this with { Bench = Bench.WithoutSweeper(name) }
        : throw new DomainException($"There is no sweeper {name} on the bench.");

    /// <summary>Gives an instrument on the bench another name, which nothing else on the schematic or the bench has.</summary>
    public Design RenameInstrument(string name, string newName)
    {
        if (newName == name)
        {
            return this;
        }

        if (Parts.ContainsKey(newName) || Bench.Supplies.ContainsKey(newName) || Bench.Meters.ContainsKey(newName)
            || Bench.Plotters.ContainsKey(newName) || Bench.Sweepers.ContainsKey(newName))
        {
            throw new DomainException($"{newName} is already on the schematic or the bench. Choose another name.");
        }

        var renamed = Bench.Supplies.TryGetValue(name, out var supply)
            ? Bench.WithoutSupply(name).WithSupply(supply with { Name = newName })
            : Bench.Meters.TryGetValue(name, out var meter)
                ? Bench.WithoutMeter(name).WithMeter(meter with { Name = newName })
                : Bench.Plotters.TryGetValue(name, out var plotter)
                    ? Bench.WithoutPlotter(name).WithPlotter(plotter with { Name = newName })
                    : Bench.Sweepers.TryGetValue(name, out var sweeper)
                        ? Bench.WithoutSweeper(name).WithSweeper(sweeper with { Name = newName })
                        : throw new DomainException($"There is no instrument {name} on the bench.");
        return this with { Bench = renamed.WithInstrumentRenamedInOthers(name, newName) };
    }

    public Design RemoveMeter(string name) => Bench.Meters.ContainsKey(name)
        ? this with { Bench = Bench.WithoutMeter(name) }
        : throw new DomainException($"There is no meter {name} on the bench.");

    /// <param name="percent">How far the wiper is from the first pin; null when it is not known.</param>
    public Design SetTrimmer(string reference, double? percent) => Part(reference).Definition.Behavior == Behavior.Trimmer
        ? this with { Bench = Bench.WithTrimmer(reference, percent) }
        : throw new DomainException($"{reference} is no trimmer.");

    /// <summary>Puts the circuit in an environment, or changes how warm that is.</summary>
    /// <param name="celsius">Null takes the environment away.</param>
    /// <param name="formula">What the temperature follows from. Empty: it is the given one.</param>
    public Design SetTemperature(double? celsius, string formula = "") => this with { Bench = Bench.WithEnvironment(celsius, formula) };

    /// <summary>Says how all parts with a value behave.</summary>
    /// <param name="model">Null takes the model away.</param>
    public Design SetModel(string value, SpiceModel? model) => model is not null || Bench.Models.ContainsKey(value.Trim())
        ? this with { Bench = Bench.WithModel(value, model) }
        : throw new DomainException($"There is no model for \"{value}\".");

    /// <param name="sweep">Null takes it away. One that is off is not done, so it can also be of a part that is gone.</param>
    public Design SetSweep(Sweep? sweep)
    {
        if (sweep is { IsEnabled: true })
        {
            sweep.Check(this);
        }

        return this with { Bench = Bench.WithSweep(sweep) };
    }

    /// <summary>Says what to look at in a graph. A reading does not have to be there: parts come and go.</summary>
    /// <param name="channels">Null when nobody chose.</param>
    public Design SetChannels(IReadOnlyCollection<Channel>? channels) => this with { Bench = Bench.WithChannels(channels) };

    /// <summary>Says what the horizontal axis of a sweep shows. A reading does not have to be there: parts come and go.</summary>
    /// <param name="x">Null: the parameter of the sweep.</param>
    public Design SetXAxis(Channel? x) => this with { Bench = Bench.WithX(x) };

    /// <param name="ac">Null takes it away.</param>
    public Design SetAc(AcSetup? ac)
    {
        ac?.Check(this);
        return this with { Bench = Bench.WithAc(ac) };
    }

    /// <inheritdoc cref="SetChannels"/>
    public Design SetAcChannels(IReadOnlyCollection<AcChannel>? channels) => this with { Bench = Bench.WithAcChannels(channels) };

    /// <param name="transient">Null takes it away.</param>
    public Design SetTransient(TransientSetup? transient)
    {
        var changed = this with { Bench = Bench.WithTransient(transient) };
        transient?.Check(changed);
        return changed;
    }

    /// <param name="spectrum">Null takes it away.</param>
    public Design SetSpectrum(SpectrumSetup? spectrum) => this with { Bench = Bench.WithSpectrum(spectrum) };

    /// <inheritdoc cref="SetChannels"/>
    public Design SetTransientChannels(IReadOnlyCollection<Channel>? channels) =>
        this with { Bench = Bench.WithTransientChannels(channels) };

    /// <summary>Gives one thing of a signal another value, for a sweep.</summary>
    internal Design SetSignal(SweepParameter parameter, double value)
    {
        ExcitationKind? kind = parameter.Kind switch
        {
            SweepKind.SignalVoltage => ExcitationKind.Voltage,
            SweepKind.SignalCurrent => ExcitationKind.Current,
            _ => null,
        };
        var signals = Bench.Transient?.Signals ?? [];
        if (signals.FirstOrDefault(signal => signal.Subject == parameter.Subject && signal.Kind == (kind ?? signal.Kind)) is not { Waveform: { } waveform } signal)
        {
            throw new DomainException($"There is no signal on {parameter.Subject} to change.");
        }

        var changed = waveform.With(parameter.Kind, value)
            ?? throw new DomainException($"The signal on {parameter.Subject} has nothing for \"{parameter.Name}\" to change.");
        changed.Check(signal.Subject);
        return this with
        {
            Bench = Bench.WithTransient(Bench.Transient! with { Signals = signals.Replace(signal, signal with { Waveform = changed }) }),
        };
    }

    private bool IsTrimmer(string reference) =>
        Parts.TryGetValue(reference, out var part) && part.Definition.Behavior == Behavior.Trimmer;
}
