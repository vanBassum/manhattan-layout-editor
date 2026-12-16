import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { isTried, type BenchProps } from "@/viewer/simulation/bench"
import { NumberField } from "@/viewer/simulation/NumberField"
import { TrimmerSlider } from "@/viewer/simulation/TrimmerSlider"

/** How every trimmer is turned. */
export function TrimmersSection({ bench, tried, onChange }: BenchProps) {
  const set = (reference: string, percent: number) =>
    void onChange?.({ type: "set_trimmer", reference, percent })

  return (
    <PanelSection id="trimmers" title="Trimmers">
      {bench.trimmers.map(({ reference, value, percent }) => (
        <div key={reference}>
          <Field name={reference}>
            <div className="flex items-center gap-2">
              <TrimmerSlider
                label={`Turn ${reference}`}
                percent={percent}
                onSet={onChange && ((to) => set(reference, to))}
              />
              <div className="w-24 shrink-0">
                <NumberField
                  label={`Position of ${reference}`}
                  value={percent}
                  unit="%"
                  isTried={isTried(tried, {
                    type: "set_trimmer",
                    reference,
                    percent,
                  })}
                  onSave={onChange && ((to) => set(reference, to))}
                />
              </div>
            </div>
          </Field>
          <p className="pl-19 text-[11px] text-muted-foreground">
            {value}, from pin 1
          </p>
          {percent === null && (
            <p className="text-destructive">
              The position of {reference} is not set.
            </p>
          )}
        </div>
      ))}
    </PanelSection>
  )
}
