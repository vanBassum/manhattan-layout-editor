using System.Globalization;
using System.Text.Json.Serialization;
using Manhattan.Domain.Designs;

namespace Manhattan.Application.Edits;

/// <summary>
/// An edit that changes how the circuit behaves or what is said about that, and not what is drawn or built. It can be looked at and measured before it is
/// saved, without making a version.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(SetValue), "set_value")]
[JsonDerivedType(typeof(SetSource), "set_source")]
[JsonDerivedType(typeof(SetSupply), "set_supply")]
[JsonDerivedType(typeof(RemoveSupply), "remove_supply")]
[JsonDerivedType(typeof(SetMeter), "set_meter")]
[JsonDerivedType(typeof(RemoveMeter), "remove_meter")]
[JsonDerivedType(typeof(SetPlotter), "set_plotter")]
[JsonDerivedType(typeof(RemovePlotter), "remove_plotter")]
[JsonDerivedType(typeof(SetSweeper), "set_sweeper")]
[JsonDerivedType(typeof(RemoveSweeper), "remove_sweeper")]
[JsonDerivedType(typeof(RenameInstrument), "rename_instrument")]
[JsonDerivedType(typeof(SetTrimmer), "set_trimmer")]
[JsonDerivedType(typeof(SetTemperature), "set_temperature")]
[JsonDerivedType(typeof(SetModel), "set_model")]
[JsonDerivedType(typeof(SetSweep), "set_sweep")]
[JsonDerivedType(typeof(SetChannels), "set_channels")]
[JsonDerivedType(typeof(SetXAxis), "set_x_axis")]
[JsonDerivedType(typeof(SetAc), "set_ac")]
[JsonDerivedType(typeof(SetAcChannels), "set_ac_channels")]
[JsonDerivedType(typeof(SetTransient), "set_transient")]
[JsonDerivedType(typeof(SetTransientChannels), "set_transient_channels")]
[JsonDerivedType(typeof(SetSpectrum), "set_spectrum")]
[JsonDerivedType(typeof(SetLimits), "set_limits")]
[JsonDerivedType(typeof(UseLimits), "use_limits")]
public abstract record CircuitEdit : DesignEdit
{
    /// <inheritdoc cref="DesignEdit.Types"/>
    public static new IReadOnlyCollection<string> Types { get; } = TypesOf(typeof(CircuitEdit)).Values;

    /// <summary>What it sets, to compare with <see cref="SettingIn"/>.</summary>
    internal abstract Setting Setting { get; }

    /// <summary>What a design has for what it sets. Null when the design has no such thing.</summary>
    internal abstract Setting? SettingIn(Design design);

    protected static string InText(double value) => value.ToString(CultureInfo.InvariantCulture);
}

/// <param name="Text">As people read it.</param>
/// <param name="Detail">What can differ as well without showing in the text.</param>
internal sealed record Setting(string Text, string? Detail = null);
