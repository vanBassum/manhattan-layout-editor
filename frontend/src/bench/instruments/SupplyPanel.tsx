import { quantity } from "@/components/quantity"
import { TerminalPair } from "@/bench/instruments/TerminalPair"
import { OptionInput, QuantityInput } from "@/bench/instruments/fields"
import type { Formulas } from "@/bench/instruments/formulas"
import { InstrumentFace, Setting } from "@/bench/instruments/InstrumentFace"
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
  /** For what it keeps. */
  formulas: Formulas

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
  formulas,

  onChange,
}: Props) {
  const mode = modeOf(supply.kind)
  const change =
    onChange && ((to: Partial<Supply>) => onChange({ ...supply, ...to }))
  return (
    <InstrumentFace
      readings={[
        {
          label: `Voltage of ${supply.name}`,
          text: reading && quantity(reading.volts, "V"),
        },
        {
          label: `Current of ${supply.name}`,
          text: reading && quantity(reading.amps, "A"),
        },
      ]}
    >
      <Setting name="Mode">
        <OptionInput<SupplyKind>
          label={`Mode of ${supply.name}`}
          value={supply.kind}
          options={modes.map(({ kind, name }) => ({ value: kind, name }))}
          onChange={onChange && ((kind) => onChange(inMode(supply, kind)))}
        />
      </Setting>
      <Setting name={mode.name}>
        <QuantityInput
          label={`${mode.name} of ${supply.name}`}
          value={supply.value}
          unit={mode.unit}
          formula={supply.formula}
          formulas={formulas}
          isUnsaved={isUnsaved}
          onSet={change && ((value, formula) => change({ value, formula }))}
        />
      </Setting>
      <TerminalPair
        name={supply.name}
        positive={supply.positive}
        negative={supply.negative}
        terminals={terminals}
        onChange={change}
      />
    </InstrumentFace>
  )
}
