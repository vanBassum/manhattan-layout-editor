import { useParams, useSearchParams } from "react-router"

import { useStored } from "@/settings/useStored"
import type { CircuitEdit } from "@/viewer/edits"
import type { Selection } from "@/viewer/selection"
import type { Step } from "@/viewer/Toolbar"
import { useHistory } from "@/viewer/useDesign"
import { useDesignChange } from "@/viewer/useDesignChange"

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
  const version = Number(search.get("version")) || history?.version
  const change = useDesignChange(id)
  const isCurrent = version === history?.version

  const canStep = history && isCurrent && !change.isPending
  const stepOf = (
    kind: "undo" | "redo",
    to: number | null | undefined,
    about: number | null | undefined
  ): Step => ({
    summary: history?.versions.find(({ number }) => number === about)?.summary,
    take:
      canStep && to !== null
        ? () => change.mutate({ kind, version: history.version })
        : undefined,
  })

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
    /** The change that is being made, or that was refused. */
    change,
    /** Makes a new version. False when it is refused; why is in the change. */
    save: (on: number, edits: CircuitEdit[]) =>
      change.mutateAsync({ kind: "edit", version: on, edits }).then(
        () => true,
        () => false
      ),
    restore: (number: number) =>
      change.mutate(
        { kind: "restore", number, version: history!.version },
        { onSuccess: () => setSearch({}) }
      ),
    undo: stepOf("undo", history?.undoTo, history?.version),
    redo: stepOf("redo", history?.redoTo, history?.redoTo),
  }
}

export type Project = ReturnType<typeof useProject>
