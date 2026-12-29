using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A code for everything that a result depends on, to know later whether it still holds.</summary>
internal static class CircuitInputs
{
    /// <param name="others">What it depends on apart from the circuit.</param>
    public static string CodeOf(Circuit circuit, IEnumerable<string> others)
    {
        var models = circuit.Elements
            .Select(element => element switch { Diode diode => diode.Model, Transistor transistor => transistor.Model, _ => null })
            .OfType<SpiceModel>().Select(model =>
                $"{model.Kind} {string.Join(' ', model.Parameters.Select(parameter => string.Create(CultureInfo.InvariantCulture, $"{parameter.Key}={parameter.Value:R}")))}");
        string[] inputs =
        [
            string.Create(CultureInfo.InvariantCulture, $"{circuit.Temperature:R}"),
            .. circuit.Supplies.Select(supply => supply.ToString()),
            .. circuit.Elements.Select(element => element.ToString()),
            .. models,
            .. others,
        ];
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('\n', inputs))))[..16];
    }
}
