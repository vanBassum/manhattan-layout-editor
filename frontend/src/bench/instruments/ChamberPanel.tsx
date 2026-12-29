import {
  chamberTemperature,
  isChamberTemperature,
} from "@/bench/instruments/chamber"
import { InstrumentFace } from "@/bench/instruments/InstrumentFace"
import { Field } from "@/components/Field"
import { NumberField } from "@/components/NumberField"
import { Overridden } from "@/components/Overridden"
import { quantity } from "@/components/quantity"

interface Props {
  /** What it is set to, in °C. */
  celsius: number
  /** How warm the circuit was when it was measured; null when it was not. */
  reading: number | null
  isUnsaved: boolean
  /** The sweeper that sets it now, such as S1. */
  sweptBy: string | null
  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((celsius: number) => void) | null
}

/** What is on the panel of the temperature chamber: how warm the whole circuit is. */
export function ChamberPanel({
  celsius,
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
      <Field name="Temperature">
        <Overridden by={sweptBy && `Set by ${sweptBy}`}>
          <NumberField
            label="Temperature of the chamber"
            value={celsius}
            unit={unit}
            isUnsaved={isUnsaved}
            accepts={isChamberTemperature}
            onSet={onChange}
          />
        </Overridden>
      </Field>
    </InstrumentFace>
  )
}
