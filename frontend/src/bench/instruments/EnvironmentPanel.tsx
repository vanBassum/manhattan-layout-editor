import {
  environmentTemperature,
  isEnvironmentTemperature,
} from "@/bench/instruments/environment"
import { InstrumentFace, Setting } from "@/bench/instruments/InstrumentFace"
import type { Environment } from "@/bench/instruments/settings"

import { NumberField } from "@/components/NumberField"
import { Overridden } from "@/components/Overridden"
import { quantity } from "@/components/quantity"

interface Props {
  environment: Environment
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
  onChange: ((environment: Environment) => void) | null
}

/** What is on the panel of the environment: how warm the whole circuit is. */
export function EnvironmentPanel({
  environment,
  worked,
  problemOf,
  reading,
  isUnsaved,
  sweptBy,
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
        <Overridden by={sweptBy && `Set by ${sweptBy}`}>
          <NumberField
            label="Temperature of the environment"
            value={environment.formula === "" ? environment.celsius : worked}
            formula={{
              text: environment.formula,
              problemOf,
              onSet:
                onChange &&
                ((formula) => onChange({ ...environment, formula })),
            }}
            unit={unit}
            isUnsaved={isUnsaved}
            accepts={isEnvironmentTemperature}
            onSet={
              onChange && ((celsius) => onChange({ celsius, formula: "" }))
            }
          />
        </Overridden>
      </Setting>
    </InstrumentFace>
  )
}
