import { Choice } from "@/drafts/Choice"
import { Field } from "@/components/Field"
import { PanelSection } from "@/components/PanelSection"
import {
  overrideOf,
  setterOf,
  type BenchProps,
} from "@/viewer/simulation/bench"
import { trimmersHelp } from "@/viewer/simulation/help"
import { NumberField } from "@/components/NumberField"
import { Overridden } from "@/components/Overridden"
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
      summary={bench.trimmers
        .map(({ reference, percent }) => `${reference} ${percent ?? "?"} %`)
        .join(", ")}
    >
      {bench.trimmers.map(({ reference, percent: measured }) => {
        const pending = draft?.pendingOf({
          type: "set_trimmer",
          reference,
          percent: null,
        })
        const edit = pending?.change.edit
        const percent = edit?.type === "set_trimmer" ? edit.percent : measured
        const by = overrideOf(props, {
          type: "set_trimmer",
          reference,
          percent: null,
        })
        const set =
          change &&
          ((to: number) =>
            change({ type: "set_trimmer", reference, percent: to }))
        return (
          <div key={reference}>
            <Field name={reference}>
              <Overridden by={by}>
                <div className="flex items-center gap-2">
                  <TrimmerSlider
                    label={`Turn ${reference}`}
                    percent={percent}
                    onSet={set}
                  />
                  <div className="w-24 shrink-0">
                    <NumberField
                      label={`Position of ${reference}`}
                      value={percent}
                      unit="%"
                      isUnsaved={edit !== undefined}
                      onSet={set}
                    />
                  </div>
                </div>
              </Overridden>
              <Choice pending={pending} draft={draft} />
            </Field>
            {percent === null && by === null && (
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
