import { Choice } from "@/drafts/Choice"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { setterOf, type BenchProps } from "@/viewer/simulation/bench"
import { NumberField } from "@/viewer/simulation/NumberField"

export function TemperatureSection(props: BenchProps) {
  const { bench, draft } = props
  const change = setterOf(props)
  const pending = draft?.pendingOf({
    type: "set_temperature",
    celsius: bench.temperature,
  })
  const edit = pending?.change.edit
  return (
    <PanelSection id="temperature" title="Temperature">
      <Field name="All parts">
        <NumberField
          label="Temperature"
          value={
            edit?.type === "set_temperature" ? edit.celsius : bench.temperature
          }
          unit="°C"
          isUnsaved={edit !== undefined}
          onSet={
            change &&
            ((celsius) => change({ type: "set_temperature", celsius }))
          }
        />
        <Choice pending={pending} draft={draft} />
      </Field>
    </PanelSection>
  )
}
