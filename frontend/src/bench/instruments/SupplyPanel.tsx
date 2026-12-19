import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { quantity } from "@/components/quantity"
import { TerminalPair } from "@/bench/instruments/TerminalPair"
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
  return (
    <div className="flex h-full flex-col px-3 py-1.5 text-sm">
      <ToggleGroup
        aria-label={`Mode of ${supply.name}`}
        variant="outline"
        size="sm"
        className="mb-1 w-full [@container(max-height:139px)]:hidden"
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
      <div className="[@container(max-height:69px)]:hidden">
        <Field name={mode.name}>
          <NumberField
            label={`${mode.name} of ${supply.name}`}
            value={supply.value}
            unit={mode.unit}
            isUnsaved={isUnsaved}
            onSet={change && ((value) => change({ value }))}
          />
        </Field>
      </div>
      <div className="[@container(max-height:139px)]:hidden">
        <Field name="Terminals">
          <TerminalPair
            name={supply.name}
            positive={supply.positive}
            negative={supply.negative}
            terminals={terminals}
            onChange={change}
          />
        </Field>
      </div>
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
