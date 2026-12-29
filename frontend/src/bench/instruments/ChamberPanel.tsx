import {
  chamberTemperature,
  isChamberTemperature,
} from "@/bench/instruments/chamber"
import { InstrumentFace } from "@/bench/instruments/InstrumentFace"
import type { Chamber } from "@/bench/instruments/settings"
import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { Overridden } from "@/components/Overridden"
import { quantity } from "@/components/quantity"

interface Props {
  chamber: Chamber
  /** What its formula gives; null when it has none, or when that has no value. */
  worked: number | null
  /** Why it cannot have this formula. Null when it can. */
  problemOf: (formula: string) => string | null
  /** How warm the circuit was when it was measured; null when it was not. */
  reading: number | null
  isUnsaved: boolean
  /** The sweeper that sets it now, such as S1. */
  sweptBy: string | null
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((chamber: Chamber) => void) | null
}

/** What is on the panel of the temperature chamber: how warm the whole circuit is. */
export function ChamberPanel({
  chamber,
  worked,
  problemOf,
  reading,
  isUnsaved,
  sweptBy,
  onChange,
}: Props) {
  const { unit } = chamberTemperature
  return (
    <InstrumentFace
      readings={[
        {
          label: "Temperature in the chamber",
          text: reading === null ? null : quantity(reading, unit),
        },
      ]}
    >
      <Field name="Set to">
        <Overridden by={sweptBy && `Set by ${sweptBy}`}>
          <NumberField
            label="Temperature of the chamber"
            value={chamber.formula === "" ? chamber.celsius : worked}
            formula={{
              text: chamber.formula,
              problemOf,
              onSet:
                onChange && ((formula) => onChange({ ...chamber, formula })),
            }}
            unit={unit}
            isUnsaved={isUnsaved}
            accepts={isChamberTemperature}
            onSet={
              onChange && ((celsius) => onChange({ celsius, formula: "" }))
            }
          />
        </Overridden>
      </Field>
    </InstrumentFace>
  )
}
