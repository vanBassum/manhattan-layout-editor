import { useQuery } from "@tanstack/react-query"
import { useEffect, useSyncExternalStore } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap, type ApiClient, type Schemas } from "@/api/client"
import {
  discarded,
  isSame,
  redone,
  undone,
  withChange,
  withoutChange,
  withoutNeedless,
  type Change,
} from "@/drafts/draft"
import { useDraftStore } from "@/drafts/DraftContext"
import { targetOf, type CircuitEdit } from "@/viewer/edits"

/** A change with how it stands. As long as nothing else is known, it can be saved. */
export type Pending = Schemas["ReviewedChange"] & { change: Change }

/** Whether somebody has to choose before it can be saved. */
export const isBlocked = ({ state }: Pending) =>
  state === "conflict" || state === "impossible"

const noChanges: Change[] = []

/** What is not saved of a project. The browser keeps it, for all its tabs together. */
export function useChanges(projectId: string) {
  const store = useDraftStore()
  return useSyncExternalStore(store.subscribe, () => store.get(projectId))
}

/** What is not saved of a project, how that stands, and everything that can be done with it. */
export function useDraft(projectId: string, version: number | undefined) {
  const api = useApi()
  const store = useDraftStore()
  const draft = useChanges(projectId)
  const changes = draft?.changes ?? noChanges

  const { data: reviewed, isPlaceholderData } = useQuery({
    queryKey: ["draft", projectId, version, changes],
    queryFn: ({ signal }) =>
      reviewChanges(api, projectId, version!, changes, signal),
    enabled: version !== undefined && changes.length > 0,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? previous : undefined,
  })

  // Somebody else can have saved the same. Then there is nothing left to save.
  useEffect(() => {
    const needless = reviewed?.filter(({ state }) => state === "same") ?? []
    if (needless.length > 0 && !isPlaceholderData) {
      store.update(projectId, (current) =>
        withoutNeedless(
          current,
          needless.map(({ change }) => change)
        )
      )
    }
  }, [store, projectId, reviewed, isPlaceholderData])

  const pending = changes.map(
    (change): Pending =>
      reviewed?.find((other) => isSame(other.change, change)) ?? {
        change,
        state: "unsaved",
        saved: null,
        problem: null,
      }
  )

  return {
    /** Until then it is not known what there is to see. */
    isLoaded: draft !== undefined,
    changes,
    pending,
    /** The change to the same setting as this edit, if there is one. */
    pendingOf: (edit: CircuitEdit) =>
      pending.find(({ change }) => targetOf(change.edit) === targetOf(edit)),
    /**
     * Edits that belong together are given together, so that nothing halfway is ever measured.
     * @param madeOn The version that is on the screen: that is what the user looked at.
     */
    set: (madeOn: number, ...edits: CircuitEdit[]) =>
      store.update(projectId, (current) =>
        edits.reduce(
          (draft, edit) => withChange(draft, { edit, madeOn }),
          current
        )
      ),
    /** Chooses for the change, now that it is known what somebody else saved. */
    keep: ({ change: { edit } }: Pending) =>
      store.update(projectId, (current) =>
        withChange(current, { edit, madeOn: version! })
      ),
    drop: ({ change }: Pending) =>
      store.update(projectId, (current) => withoutChange(current, change)),
    discard: () => store.update(projectId, discarded),
    undo: {
      summary: draft?.past.at(-1)?.summary,
      take:
        draft && draft.past.length > 0
          ? () => store.update(projectId, undone)
          : undefined,
    },
    redo: {
      summary: draft?.future[0]?.summary,
      take:
        draft && draft.future.length > 0
          ? () => store.update(projectId, redone)
          : undefined,
    },
  }
}

export type ProjectDraft = ReturnType<typeof useDraft>

export async function reviewChanges(
  api: ApiClient,
  id: string,
  version: number,
  changes: Change[],
  signal?: AbortSignal
): Promise<Pending[]> {
  const reviewed = await unwrap(
    api.POST("/api/projects/{id}/draft", {
      params: { path: { id } },
      body: { version, changes },
      signal,
    })
  )
  return reviewed.map((review, k) => ({ ...review, change: changes[k] }))
}
