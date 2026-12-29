using System.ComponentModel;
using System.Reflection;
using System.Text.Json.Serialization;
using Manhattan.Domain;
using Manhattan.Domain.Designs;

namespace Manhattan.Application.Edits;

/// <summary>One edit of a design, as an AI or the viewer asks for it.</summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(AddPart), "add_part")]
[JsonDerivedType(typeof(RemoveParts), "remove_parts")]
[JsonDerivedType(typeof(RenamePart), "rename_part")]
[JsonDerivedType(typeof(SetValue), "set_value")]
[JsonDerivedType(typeof(SetFootprint), "set_footprint")]
[JsonDerivedType(typeof(KeepOffBoard), "keep_off_board")]
[JsonDerivedType(typeof(SetComponent), "set_component")]
[JsonDerivedType(typeof(DefineComponent), "define_component")]
[JsonDerivedType(typeof(MoveSymbols), "move_symbols")]
[JsonDerivedType(typeof(MoveText), "move_text")]
[JsonDerivedType(typeof(SetWires), "set_wires")]
[JsonDerivedType(typeof(AddWires), "add_wires")]
[JsonDerivedType(typeof(RemoveWires), "remove_wires")]
[JsonDerivedType(typeof(SetLabels), "set_labels")]
[JsonDerivedType(typeof(AddLabels), "add_labels")]
[JsonDerivedType(typeof(RemoveLabels), "remove_labels")]
[JsonDerivedType(typeof(SetNoConnects), "set_no_connects")]
[JsonDerivedType(typeof(UpdateBoard), "update_board")]
[JsonDerivedType(typeof(MovePart), "move_part")]
[JsonDerivedType(typeof(BendLead), "bend_lead")]
[JsonDerivedType(typeof(StraightenLeads), "straighten_leads")]
[JsonDerivedType(typeof(SetIsland), "set_island")]
[JsonDerivedType(typeof(MoveIsland), "move_island")]
[JsonDerivedType(typeof(SetIsolation), "set_isolation")]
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
public abstract record DesignEdit
{
    private static readonly Dictionary<Type, string> TypeNames = TypesOf(typeof(DesignEdit));

    /// <summary>The value of "type" of every edit there is.</summary>
    public static IReadOnlyCollection<string> Types => TypeNames.Values;

    public abstract Design Apply(Design design);

    /// <summary>Makes the edits one after the other. Says which one is not possible, and then makes none.</summary>
    public static Design ApplyAll(Design design, IReadOnlyList<DesignEdit> edits)
    {
        if (edits.Count == 0)
        {
            throw new DomainException("There are no edits. Give at least one.");
        }

        if (edits.Any(edit => edit is null))
        {
            throw new DomainException("One of the edits is null. Leave it out, or say what to do.");
        }

        for (var k = 0; k < edits.Count; k++)
        {
            try
            {
                design = edits[k].Apply(design);
            }
            catch (DomainException problem)
            {
                throw new DomainException(
                    $"Edit {k + 1} of {edits.Count} ({TypeNames[edits[k].GetType()]}): {problem.Message} Nothing was changed.");
            }
        }

        return design;
    }

    protected static Dictionary<Type, string> TypesOf(Type edits) => edits
        .GetCustomAttributes<JsonDerivedTypeAttribute>(inherit: false)
        .ToDictionary(type => type.DerivedType, type => (string)type.TypeDiscriminator!);
}

[Description("Connects one pin of a new part to a net.")]
public sealed record PinNet
{
    [Description("The pin number.")]
    public required string Pin { get; init; }

    [Description("The name of the net. The pin gets a label with this name.")]
    public required string Net { get; init; }
}
