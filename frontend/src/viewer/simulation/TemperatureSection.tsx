import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { isTried, type BenchProps } from "@/viewer/simulation/bench"
import { NumberField } from "@/viewer/simulation/NumberField"

export function TemperatureSection({
  bench: { temperature },
  tried,
  onChange,
}: BenchProps) {
  return (
    <PanelSection id="temperature" title="Temperature">
      <Field name="All parts">
        <NumberField
          label="Temperature"
          value={temperature}
          unit="°C"
          isTried={isTried(tried, {
            type: "set_temperature",
            celsius: temperature,
          })}
          onSave={
            onChange &&
            ((celsius) => void onChange({ type: "set_temperature", celsius }))
          }
        />
      </Field>
    </PanelSection>
  )
}
