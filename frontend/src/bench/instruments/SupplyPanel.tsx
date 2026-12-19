import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  inMode,
  modeOf,
  modes,
  type Supply,
  type SupplyKind,
  type SupplyReading,
} from "@/bench/instruments/supplies"

interface Props {
  supply: Supply
  /** What its ends can be connected to. */
  terminals: string[]
  /** What it measured; null when it does not run, or when nothing could be measured. */
  reading: SupplyReading | null
  isUnsaved: boolean
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((supply: Supply) => void) | null
}

/**
 * What is on the panel of a DC source. It keeps a voltage or a current, and the other follows from the circuit. In
 * both it delivers out of + and takes back in at −; below, the voltage from − to + and the current out of +.
 */
export function SupplyPanel({
  supply,
  terminals,
  reading,
  isUnsaved,
  onChange,
}: Props) {
  const mode = modeOf(supply.kind)
  const change =
    onChange && ((to: Partial<Supply>) => onChange({ ...supply, ...to }))
  const end = (sign: string, which: "positive" | "negative") => {
    const other = which === "positive" ? supply.negative : supply.positive
    return (
      <>
        <span className="text-muted-foreground">{sign}</span>
        <div className="min-w-0 flex-1">
          <SelectMenu
            label={`${which === "positive" ? "Positive" : "Negative"} of ${supply.name}`}
            value={supply[which]}
            options={terminals.map((terminal) => ({
              value: terminal,
              name: terminal,
              why: terminal === other ? "The other end is here" : undefined,
            }))}
            onChange={change && ((terminal) => change({ [which]: terminal }))}
          />
        </div>
      </>
    )
  }
  return (
    <div className="flex h-full flex-col px-3 py-1.5 text-sm">
      <ToggleGroup
        aria-label={`Mode of ${supply.name}`}
        variant="outline"
        size="sm"
        className="mb-1 w-full"
        disabled={!onChange}
        value={[supply.kind]}
        onValueChange={([next]) => {
          if (next && next !== supply.kind) {
            onChange?.(inMode(supply, next as SupplyKind))
          }
        }}
      >
        {modes.map(({ kind, name }) => (
          <ToggleGroupItem key={kind} value={kind} className="flex-1">
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Field name={mode.name}>
        <NumberField
          label={`${mode.name} of ${supply.name}`}
          value={supply.value}
          unit={mode.unit}
          isUnsaved={isUnsaved}
          onSet={change && ((value) => change({ value }))}
        />
      </Field>
      <Field name="Terminals">
        <div className="flex items-center gap-1.5">
          {end("+", "positive")}
          {end("−", "negative")}
        </div>
      </Field>
      <div className="mt-auto flex items-baseline justify-between text-lg font-medium tabular-nums">
        <output aria-label={`Voltage of ${supply.name}`}>
          {reading ? quantity(reading.volts, "V") : "—"}
        </output>
        <output aria-label={`Current of ${supply.name}`}>
          {reading ? quantity(reading.amps, "A") : "—"}
        </output>
      </div>
    </div>
  )
}
