import { Field } from "@/components/Field"
import { rangeHelp } from "@/viewer/simulation/help"
import { NumberField } from "@/components/NumberField"
import { SelectMenu } from "@/components/SelectMenu"
import {
  axisOf,
  keyOf,
  nameOf,
  type SweepAxis,
  type SweepOption,
} from "@/viewer/simulation/sweep/sweep"

interface Props {
  /** Such as "X-axis". */
  label: string
  use: "x" | "traces"
  axis: SweepAxis | null
  options: SweepOption[]
  isUnsaved: boolean
  /** What the step was before a swap changed it. Null when it did not. */
  stepBefore: number | null
  onChange: ((axis: SweepAxis | null) => void) | null
  /** The other axis, whose parameter cannot be chosen for this one too. */
  other?: { name: string; axis: SweepAxis | null }
}

const none = "none"

const names = { from: "From", to: "To", step: "Step" }

const groups: Record<SweepAxis["kind"], string> = {
  trimmer: "Trimmers",
  temperature: "Circuit",
  supply: "DC sources",
  voltage: "DC sources",
  current: "Current sources",
  resistance: "Resistors",
  capacitance: "Capacitors",
  inductance: "Inductors",
  signalVoltage: "Signals",
  signalCurrent: "Signals",
  signalFrequency: "Signals",
  signalEdge: "Signals",
  signalWidth: "Signals",
  signalDelay: "Signals",
}

/** Which parameter changes, and over which values. */
export function AxisFields({
  label,
  use,
  axis,
  options,
  isUnsaved,
  stepBefore,
  onChange,
  other,
}: Props) {
  const unit = axis && options.find((o) => keyOf(o) === keyOf(axis))?.unit
  const choices = options.map((option) => ({
    value: keyOf(option),
    name: nameOf(option),
    group: groups[option.kind],
    why:
      other?.axis && keyOf(other.axis) === keyOf(option)
        ? `On the ${other.name}`
        : undefined,
  }))

  return (
    <>
      <Field name="Parameter">
        <SelectMenu
          label={`${label} parameter`}
          value={axis ? keyOf(axis) : none}
          fallback={axis ? nameOf(axis) : "None"}
          options={
            use === "traces"
              ? [{ value: none, name: "None" }, ...choices]
              : choices
          }
          onChange={
            onChange &&
            ((key) => {
              const option = options.find((o) => keyOf(o) === key)
              onChange(option ? axisOf(option, use) : null)
            })
          }
        />
      </Field>
      {axis &&
        (["from", "to", "step"] as const).map((part) => (
          <Field key={part} name={names[part]} help={rangeHelp[part]}>
            <NumberField
              label={`${label} ${part}`}
              value={axis[part]}
              unit={unit ?? ""}
              isUnsaved={isUnsaved}
              onSet={
                onChange && ((value) => onChange({ ...axis, [part]: value }))
              }
            />
          </Field>
        ))}
      {axis && stepBefore !== null && (
        <p
          role="status"
          className="my-1 rounded-md border border-primary/40 bg-accent px-2 py-1.5 text-accent-foreground"
        >
          The swap changed the step from{" "}
          <strong>
            {stepBefore} {unit}
          </strong>{" "}
          to{" "}
          <strong>
            {axis.step} {unit}
          </strong>
          :{" "}
          {use === "x"
            ? "a curve needs more points."
            : "so many traces cannot be told apart."}{" "}
          Swap again to get it back.
        </p>
      )}
    </>
  )
}
