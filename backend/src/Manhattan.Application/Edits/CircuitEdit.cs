using System.Text.Json.Serialization;

namespace Manhattan.Application.Edits;

/// <summary>
/// An edit that changes how the circuit behaves and not what is drawn or built. A measurement can also make it for itself
/// only, to try something without making a version.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(SetValue), "set_value")]
[JsonDerivedType(typeof(SetSource), "set_source")]
[JsonDerivedType(typeof(SetTrimmer), "set_trimmer")]
[JsonDerivedType(typeof(SetTemperature), "set_temperature")]
[JsonDerivedType(typeof(SetModel), "set_model")]
public abstract record CircuitEdit : DesignEdit
{
    /// <inheritdoc cref="DesignEdit.Types"/>
    public static new IReadOnlyCollection<string> Types { get; } = TypesOf(typeof(CircuitEdit)).Values;
}
