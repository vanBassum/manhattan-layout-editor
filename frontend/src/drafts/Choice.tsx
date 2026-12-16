import { Button } from "@/components/ui/button"
import { isBlocked, type Pending, type ProjectDraft } from "@/drafts/useDraft"
import { partsOf } from "@/viewer/edits"

interface Props {
  /** The change that there may be to a setting. */
  pending: Pending | undefined
  draft: ProjectDraft | null
}

/** What stops a change from being saved, and the ways out. Nothing as long as it can be saved. */
export function Choice({ pending, draft }: Props) {
  if (!draft || !pending || !isBlocked(pending)) {
    return null
  }
  const { state, saved, problem } = pending
  const [setting, text] = partsOf(pending.change.edit)
  return (
    <div
      role="group"
      aria-label={`${setting} cannot be saved`}
      className="flex flex-wrap items-center gap-1 pb-1"
    >
      <p className="w-full text-destructive">
        {problem ?? `Saved meanwhile: ${saved}`}
      </p>
      {state === "conflict" && (
        <Button size="sm" variant="outline" onClick={() => draft.keep(pending)}>
          Keep {text}
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => draft.drop(pending)}>
        {state === "conflict" ? `Use ${saved}` : "Discard"}
      </Button>
    </div>
  )
}
