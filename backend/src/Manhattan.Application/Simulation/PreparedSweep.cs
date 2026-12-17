using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Manhattan.Application.Limits;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>The sweep of a design, that can be measured: nothing is missing.</summary>
public sealed record PreparedSweep
{
    internal int Version { get; }

    internal Design Design { get; }

    internal Sweep Sweep { get; }

    /// <summary>The circuit at the first point.</summary>
    internal Circuit First { get; }

    internal LimitChecker Limits { get; }

    internal string Inputs { get; }

    private PreparedSweep(int version, Design design, Sweep sweep, Circuit first)
    {
        (Version, Design, Sweep, First, Limits) = (version, design, sweep, first, new(design));
        Inputs = InputsOf(first, sweep, Limits);
    }

    /// <summary>Refused when it cannot be measured.</summary>
    internal static PreparedSweep Of(int version, Design design)
    {
        var sweep = SweepOption.SweepOf(design);
        sweep.Check(design);

        // The values of a sweep do not change what is missing: where they could, they are refused before.
        var first = new Circuit(sweep.Over(design).First());
        return first.Gaps.Count == 0
            ? new(version, design, sweep, first)
            : throw new DomainException($"Nothing was measured. {string.Join(' ', first.Gaps.Select(gap => gap.Message))}");
    }

    /// <summary>The design at one point of a result of this sweep.</summary>
    internal Design At(SweepPoint point) => point.Inputs == Inputs
        ? Sweep.At(Design, point.X, point.Trace)
        : throw new DomainException("The circuit or the sweep changed since this point was measured. Run the sweep again.");

    /// <summary>
    /// A code for everything that the result depends on: the circuit at the first point, and how the parameters change from
    /// there. What the design has for such a parameter itself is not in it.
    /// </summary>
    internal static string InputsOf(Circuit first, Sweep sweep, LimitChecker limits)
    {
        var models = first.Elements
            .Select(element => element switch { Diode diode => diode.Model, Transistor transistor => transistor.Model, _ => null })
            .OfType<SpiceModel>().Select(model =>
                $"{model.Kind} {string.Join(' ', model.Parameters.Select(parameter => string.Create(CultureInfo.InvariantCulture, $"{parameter.Key}={parameter.Value:R}")))}");
        string[] inputs =
        [
            sweep.X.ToString(),
            $"{sweep.Traces}",
            string.Create(CultureInfo.InvariantCulture, $"{first.Temperature:R}"),
            .. first.Sources.Select(source => source.ToString()),
            .. first.Elements.Select(element => element.ToString()),
            .. models,
            .. limits.Inputs,
        ];
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('\n', inputs))))[..16];
    }
}

/// <summary>One point of a result of a sweep, to look at by itself.</summary>
/// <param name="Trace">The value of the second parameter. Null when there is none.</param>
/// <param name="Inputs">Those of the result. When they are others now, it would be another point.</param>
public sealed record SweepPoint(decimal X, decimal? Trace, string Inputs);
