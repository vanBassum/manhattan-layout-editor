import { useQuery } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import type { Standing } from "@/chart/ChartPanel"
import { isBlocked } from "@/drafts/useDraft"
import {
  hasAll,
  type TransientData,
  type TransientResult,
} from "@/viewer/simulation/transient/transient"
import { useDetail } from "@/viewer/simulation/transient/useDetail"
import { useRun } from "@/viewer/simulation/useRun"
import type { Project } from "@/viewer/useProject"

type Channel = Schemas["ChannelData"]

const noChannels: Channel[] = []

/** How a project is measured over the time, what was measured, and whether that still counts. */
export function useTransientState(project: Project, isInUse: boolean) {
  const { id, version, changes, draft } = project
  const api = useApi()
  const { data, isPlaceholderData, error } = useQuery({
    queryKey: ["transient-setup", id, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/transient/setup", {
          params: { path: { id } },
          body: { version: version!, changes },
          signal,
        })
      ),
    enabled: isInUse && version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === id ? previous : undefined,
  })
  const run = useRun<TransientResult>(
    "transient",
    id,
    (version, changes, signal) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/transient", {
          params: { path: { id } },
          body: { version, changes },
          signal,
          parseAs: "stream",
        })
      )
  )
  const isFresh = data !== undefined && !isPlaceholderData
  // Without an answer the last one stays, so that everything is still there to change.
  const [last, setLast] = useState(data)
  if (data && data !== last) {
    setLast(data)
  }
  const setup = data ?? last

  // What somebody just chose shows at once, also when it cannot be done.
  const pending = draft?.pendingOf({ type: "set_transient", transient: null })
  const edit = pending?.change.edit
  const transient =
    (edit?.type === "set_transient" ? edit.transient : null) ?? setup?.transient
  const pendingChannels = draft?.pendingOf({
    type: "set_transient_channels",
    channels: null,
  })
  const channelsEdit = pendingChannels?.change.edit
  const channels =
    (channelsEdit?.type === "set_transient_channels"
      ? channelsEdit.channels
      : null) ??
    setup?.channels ??
    noChannels

  const isStuck = pending !== undefined && isBlocked(pending)
  const problems = !isFresh
    ? []
    : data.missing.length > 0
      ? data.missing.map(({ message }) => message)
      : data.problem
        ? [data.problem]
        : []

  function standingOf(result: TransientResult): Standing {
    if (isStuck || (isFresh && data.inputs !== result.inputs)) {
      return "old"
    }
    return isFresh ? "current" : "unknown"
  }
  const standing = run.result ? standingOf(run.result) : "current"
  const detail = useDetail(project, standing === "current" ? run.result : null)
  const start =
    version !== undefined && !isStuck && problems.length === 0
      ? () => run.start(version, changes)
      : null

  // Something else to look at in the same circuit: somebody asked for this measurement already, so it goes on by itself.
  const wanted = JSON.stringify(channels.map(({ reading }) => reading))
  const askedFor = useRef<string>(null)
  const isIncomplete =
    isInUse &&
    isFresh &&
    run.result !== null &&
    standing === "current" &&
    run.progress === null &&
    !hasAll(run.result, channels)
  const complete = useEffectEvent(() => {
    // Once: when that fails it says why, and Run tries again.
    if (askedFor.current !== wanted) {
      askedFor.current = wanted
      start?.()
    }
  })
  useEffect(() => {
    if (isIncomplete) {
      complete()
    }
  }, [isIncomplete, wanted])

  return {
    setup,
    isFresh,
    error,
    transient,
    /** Changes how it is measured. Null when that is not possible. */
    change:
      draft && transient && version !== undefined
        ? (update: Partial<TransientData>) =>
            draft.set(version, {
              type: "set_transient",
              transient: { ...transient, ...update },
            })
        : null,
    pending,
    /** Whether somebody has to choose before it counts. */
    isStuck,
    /** Why it cannot be measured. */
    problems,
    channels,
    pendingChannels,
    changeChannels:
      draft && version !== undefined
        ? (next: Channel[]) =>
            draft.set(version, {
              type: "set_transient_channels",
              channels: next,
            })
        : null,
    run,
    /** More steps of what is in sight. */
    detail,
    start,
    standing,
  }
}

export type TransientState = ReturnType<typeof useTransientState>
