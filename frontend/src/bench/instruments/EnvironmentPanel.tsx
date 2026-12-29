import {
  environmentTemperature,
  isEnvironmentTemperature,
  temperatureRange,
} from "@/bench/instruments/environment"
import { QuantityInput } from "@/bench/instruments/fields"
import type { Formulas } from "@/bench/instruments/formulas"
import { InstrumentFace, Setting } from "@/bench/instruments/InstrumentFace"
import type { Environment } from "@/bench/instruments/settings"

import { quantity } from "@/components/quantity"

interface Props {
  environment: Environment
  /** For the temperature. */
  formulas: Formulas
  /** How warm the circuit was when it was measured; null when it was not. */
  reading: number | null
  isUnsaved: boolean

  /** Null when it cannot be changed, such as on an older version. */
  onChange: ((environment: Environment) => void) | null
}

/** What is on the panel of the environment: how warm the whole circuit is. */
export function EnvironmentPanel({
  environment,
  formulas,
  reading,
  isUnsaved,

  onChange,
}: Props) {
  const { unit } = environmentTemperature
  return (
    <InstrumentFace
      readings={[
        {
          label: "Temperature in the environment",
          text: reading === null ? null : quantity(reading, unit),
        },
      ]}
    >
      <Setting name="Temperature">
        <QuantityInput
          label="Temperature of the environment"
          value={environment.celsius}
          unit={unit}
          formula={environment.formula}
          formulas={formulas}
          accepts={isEnvironmentTemperature}
          allowed={temperatureRange}
          isUnsaved={isUnsaved}
          onSet={
            onChange && ((celsius, formula) => onChange({ celsius, formula }))
          }
        />
      </Setting>
    </InstrumentFace>
  )
}
