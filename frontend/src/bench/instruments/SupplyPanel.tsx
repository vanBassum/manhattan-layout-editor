import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { Overridden } from "@/components/Overridden"
import { quantity } from "@/components/quantity"
import { TerminalPair } from "@/bench/instruments/TerminalPair"
import { Choice, InstrumentFace } from "@/bench/instruments/InstrumentFace"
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
  /** What its formula gives; null when it has none, or when that has no value. */
  worked: number | null
  /** Why it cannot have this formula. Null when it can. */
  problemOf: (formula: string) => string | null
  /** The sweeper that sets its value now, such as S1. */
  sweptBy: string | null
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
  worked,
  problemOf,
  sweptBy,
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
      terminals={
        <Field name="Terminals">
          <TerminalPair
            name={supply.name}
            positive={supply.positive}
            negative={supply.negative}
            terminals={terminals}
            onChange={change}
          />
        </Field>
      }
    >
      <Field name="Mode">
        <Choice<SupplyKind>
          label={`Mode of ${supply.name}`}
          value={supply.kind}
          options={modes.map(({ kind, name }) => ({ value: kind, name }))}
          onChange={onChange && ((kind) => onChange(inMode(supply, kind)))}
        />
      </Field>
      <Field name={mode.name}>
        <Overridden by={sweptBy && `Set by ${sweptBy}`}>
          <NumberField
            label={`${mode.name} of ${supply.name}`}
            value={supply.formula === "" ? supply.value : worked}
            formula={{
              text: supply.formula,
              problemOf,
              onSet: change && ((formula) => change({ formula })),
            }}
            unit={mode.unit}
            isUnsaved={isUnsaved}
            onSet={change && ((value) => change({ value, formula: "" }))}
          />
        </Overridden>
      </Field>
    </InstrumentFace>
  )
}
