import { Choice } from "@/drafts/Choice"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { setterOf, sweptText, type BenchProps } from "@/viewer/simulation/bench"
import { trimmersHelp } from "@/viewer/simulation/help"
import { NumberField } from "@/viewer/simulation/NumberField"
import { TrimmerSlider } from "@/viewer/simulation/TrimmerSlider"

/** How every trimmer is turned. */
export function TrimmersSection(props: BenchProps) {
  const { bench, draft } = props
  const change = setterOf(props)

  return (
    <PanelSection
      id="trimmers"
      title="Trimmers"
      help={trimmersHelp(bench.trimmers[0].percent)}
    >
      {bench.trimmers.map(({ reference, value, percent: measured }) => {
        const pending = draft?.pendingOf({
          type: "set_trimmer",
          reference,
          percent: null,
        })
        const edit = pending?.change.edit
        const percent = edit?.type === "set_trimmer" ? edit.percent : measured
        const isSwept = props.swept?.has(`set_trimmer ${reference}`)
        const set =
          !isSwept &&
          change &&
          ((to: number) =>
            change({ type: "set_trimmer", reference, percent: to }))
        return (
          <div key={reference}>
            <Field name={reference}>
              <div className="flex items-center gap-2">
                <TrimmerSlider
                  label={`Turn ${reference}`}
                  percent={percent}
                  onSet={set || null}
                />
                <div className="w-24 shrink-0">
                  <NumberField
                    label={`Position of ${reference}`}
                    value={percent}
                    unit="%"
                    isUnsaved={edit !== undefined}
                    onSet={set || null}
                  />
                </div>
              </div>
              <Choice pending={pending} draft={draft} />
            </Field>
            <p className="pl-19 text-[11px] text-muted-foreground">
              {isSwept ? sweptText : `${value}, from pin 1`}
            </p>
            {percent === null && !isSwept && (
              <p className="text-destructive">
                The position of {reference} is not set.
              </p>
            )}
          </div>
        )
      })}
    </PanelSection>
  )
}
