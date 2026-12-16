namespace Manhattan.Domain.Simulation;

/// <summary>Something between the nets of a circuit, with everything a simulator has to know about it.</summary>
/// <param name="Name">The reference of the part. Half a trimmer also has its pins, such as "RV1.1-2".</param>
public abstract record CircuitElement(string Name)
{
    /// <summary>The reference of the part it is in.</summary>
    public string Part => Name.Split('.')[0];
}

/// <param name="From">The net of its first pin; a current to the second one is positive.</param>
public sealed record Resistor(string Name, string From, string To, double Ohms) : CircuitElement(Name);

public sealed record Capacitor(string Name, string From, string To, double Farads) : CircuitElement(Name);

public sealed record Diode(string Name, string Anode, string Cathode, SpiceModel Model) : CircuitElement(Name);

public sealed record Transistor(string Name, string Collector, string Base, string Emitter, SpiceModel Model) : CircuitElement(Name);

/// <param name="From">Where it takes its current, to drive it into <paramref name="To"/>.</param>
public sealed record CurrentSource(string Name, string From, string To, double Amps) : CircuitElement(Name);

/// <summary>A direct voltage between a net and ground.</summary>
public sealed record VoltageSource(string Net, double Volts);
