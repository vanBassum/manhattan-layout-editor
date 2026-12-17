import { Field } from "@/viewer/panel/Field"
import { rangeHelp } from "@/viewer/simulation/help"
import { NumberField } from "@/viewer/simulation/NumberField"
import { exactQuantity, hasPrefix, parseQuantity } from "@/components/quantity"
import { ValueField } from "@/components/ValueField"
import { SelectMenu } from "@/components/SelectMenu"
import {
  axisOf,
  keyOf,
  nameOf,
  type SweepAxis,
  type SweepOption,
} from "@/viewer/simulation/sweep/sweep"

interface Props {
  /** "X-axis" or "Traces". */
  label: string
  use: "x" | "traces"
  axis: SweepAxis | null
  options: SweepOption[]
  isUnsaved: boolean
  /** What the step was before a swap changed it. Null when it did not. */
  stepBefore: number | null
  /** What it comes to, when it can be done. */
  values: number[] | undefined
  onChange: ((axis: SweepAxis | null) => void) | null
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
  values,
  onChange,
}: Props) {
  const unit = axis && options.find((o) => keyOf(o) === keyOf(axis))?.unit
  const choices = options.map((option) => ({
    value: keyOf(option),
    name: nameOf(option),
    group: groups[option.kind],
  }))
  const last = values?.at(-1)

  return (
    <>
      <Field name="Parameter">
        {/* As wide as the fields under it, which have a unit behind them. */}
        <div className="mr-6 py-1">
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
        </div>
      </Field>
      {axis &&
        (["from", "to", "step"] as const).map((part) => (
          <Field key={part} name={names[part]} help={rangeHelp[part]}>
            <AxisValue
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
      {axis && last !== undefined && last !== axis.to && (
        <p className="text-muted-foreground">
          The last value is {exactQuantity(last, unit ?? "")}: the steps do not
          end at {exactQuantity(axis.to, unit ?? "")}.
        </p>
      )}
    </>
  )
}

/** Small values are written as people do, such as "200 ns" and "1.5 µF". Voltages mostly have no prefix. */
function AxisValue(props: {
  label: string
  value: number
  unit: string
  isUnsaved: boolean
  onSet: ((value: number) => void) | null
}) {
  const { value, unit, onSet, ...field } = props
  return hasPrefix(unit) && unit !== "V" ? (
    // As wide as the fields that have their unit behind them.
    <div className="mr-6">
      <ValueField
        {...field}
        value={exactQuantity(value, unit)}
        accepts={(text) => parseQuantity(text, unit) !== null}
        onSet={onSet && ((text) => onSet(parseQuantity(text, unit)!))}
      />
    </div>
  ) : (
    <NumberField {...props} />
  )
}
