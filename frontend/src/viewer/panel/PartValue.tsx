import { ValueField } from "@/components/ValueField"
import { Choice } from "@/drafts/Choice"
import type { ProjectDraft } from "@/drafts/useDraft"
import type { DesignPart } from "@/viewer/design"

interface Props {
  part: DesignPart
  /** The version it is in. */
  version: number
  /** Null when nothing can be changed. */
  draft: ProjectDraft | null
}

/** The value of a part, to change it. */
export function PartValue({
  part: { reference, value },
  version,
  draft,
}: Props) {
  const pending = draft?.pendingOf({ type: "set_value", reference, value })
  const edit = pending?.change.edit
  return (
    <>
      <ValueField
        label={`Value of ${reference}`}
        value={edit?.type === "set_value" ? edit.value : value}
        isUnsaved={edit !== undefined}
        onSet={
          draft &&
          ((value) =>
            draft.set(version, { type: "set_value", reference, value }))
        }
      />
      <Choice pending={pending} draft={draft} />
    </>
  )
}
