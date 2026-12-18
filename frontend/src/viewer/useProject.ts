import { useParams, useSearchParams } from "react-router"

import type { Change } from "@/drafts/draft"
import { useDraft } from "@/drafts/useDraft"
import { useStored } from "@/settings/useStored"
import type { Selection } from "@/viewer/selection"
import type { Step } from "@/viewer/HistoryTools"
import { useHistory } from "@/viewer/useDesign"
import { useRestore } from "@/viewer/useRestore"

const noChanges: Change[] = []
const noStep: Step = { summary: undefined, take: undefined }

/**
 * The project in the address, and the version of it to look at: what every way of looking at it has in common.
 */
export function useProject() {
  const id = useParams().projectId!
  const [search, setSearch] = useSearchParams()
  // Every drawing has the same parts and nets, so they share it.
  const [selection, changeSelection] = useStored<Selection | null>(
    `selection.${id}`,
    null
  )
  const { data: history, error: historyError } = useHistory(id)
  const draft = useDraft(id, history?.version)
  const restoring = useRestore(id)

  const version = draft.isLoaded
    ? Number(search.get("version")) || history?.version
    : undefined
  // What is not saved is about the current version. An older one shows as it was.
  const isCurrent = version === history?.version

  return {
    id,
    history,
    historyError,
    /** The version to look at; undefined until it is known. */
    version,
    isCurrent,
    show: (number: number) =>
      setSearch(number === history?.version ? {} : { version: `${number}` }),
    selection,
    select: (next: Selection | null) => changeSelection(() => next),
    /** Null when nothing can be changed. */
    draft: isCurrent ? draft : null,
    /** What to show on top of the version. */
    changes: isCurrent ? draft.changes : noChanges,
    undo: isCurrent ? draft.undo : noStep,
    redo: isCurrent ? draft.redo : noStep,
    restoring,
    restore: (number: number) =>
      restoring.mutate(
        { number, version: history!.version },
        { onSuccess: () => setSearch({}) }
      ),
  }
}

export type Project = ReturnType<typeof useProject>
