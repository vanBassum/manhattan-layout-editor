import { SelectMenu } from "@/components/SelectMenu"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import { Field } from "@/viewer/panel/Field"
import type { LimitsView, PartLimits } from "@/viewer/simulation/limits/limits"

interface Props {
  part: PartLimits
  limits: LimitsView
  draft: ProjectDraft | null
}

const byValue = "by value"

/** Which limits a part has, to choose them. */
export function PartLimitsField({ part, limits, draft }: Props) {
  const { reference, chosen, kinds } = part
  const references = [reference]
  const pending = draft?.pendingOf({
    type: "use_limits",
    references,
    limits: null,
  })
  const fitting = limits.sets.filter(({ set }) =>
    set.limits.some(({ kind }) => kinds.includes(kind))
  )
  return (
    <Field name="Limits">
      <SelectMenu
        label={`Limits of ${reference}`}
        value={chosen === null ? byValue : `set ${chosen}`}
        fallback={chosen ?? ""}
        options={[
          {
            value: byValue,
            name:
              chosen === null && part.set !== null ? part.set : "By its value",
          },
          ...fitting.map(({ name }) => ({ value: `set ${name}`, name })),
        ]}
        onChange={
          draft &&
          ((next) =>
            draft.set(limits.version, {
              type: "use_limits",
              references,
              limits: next === byValue ? null : next.slice("set ".length),
            }))
        }
      />
      <Choice pending={pending} draft={draft} />
    </Field>
  )
}
