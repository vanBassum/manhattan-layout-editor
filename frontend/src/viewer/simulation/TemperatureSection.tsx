import { Choice } from "@/drafts/Choice"
import { Field } from "@/components/Field"
import { PanelSection } from "@/components/PanelSection"
import {
  overrideOf,
  setterOf,
  type BenchProps,
} from "@/viewer/simulation/bench"
import { temperatureHelp } from "@/viewer/simulation/help"
import { NumberField } from "@/components/NumberField"
import { Overridden } from "@/components/Overridden"
import { quantity } from "@/components/quantity"

export function TemperatureSection(props: BenchProps) {
  const { bench, draft } = props
  const change = setterOf(props)
  const pending = draft?.pendingOf({
    type: "set_temperature",
    celsius: bench.temperature,
  })
  const edit = pending?.change.edit
  return (
    <PanelSection
      id="temperature"
      title="Temperature"
      help={temperatureHelp}
      summary={quantity(bench.temperature, "°C")}
    >
      <Field name="All parts">
        <Overridden
          by={overrideOf(props, { type: "set_temperature", celsius: 0 })}
        >
          <NumberField
            label="Temperature"
            value={
              edit?.type === "set_temperature"
                ? edit.celsius
                : bench.temperature
            }
            unit="°C"
            isUnsaved={edit !== undefined}
            onSet={
              change &&
              ((celsius) => change({ type: "set_temperature", celsius }))
            }
          />
        </Overridden>
        <Choice pending={pending} draft={draft} />
      </Field>
    </PanelSection>
  )
}
