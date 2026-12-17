import { useQuery } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap } from "@/api/client"
import type { Standing } from "@/chart/ChartPanel"
import { isBlocked } from "@/drafts/useDraft"
import {
  hasAll,
  keyOf,
  type AcChannel,
  type AcData,
  type AcResult,
} from "@/viewer/simulation/ac/ac"
import {
  hasCutoff,
  noCutoff,
  referenceOf,
  type CutoffChoice,
} from "@/viewer/simulation/ac/cutoff"
import { useStored } from "@/settings/useStored"
import { useRun } from "@/viewer/simulation/useRun"
import type { Project } from "@/viewer/useProject"

const noChannels: AcChannel[] = []

/** How the frequency response of a project is set, what was measured, and whether that still counts. */
export function useAcState(
  { id, version, changes, draft }: Project,
  isInUse: boolean
) {
  const api = useApi()
  const [cutoff, changeCutoff] = useStored(`ac.cutoff.${id}`, noCutoff)
  const reference = referenceOf(cutoff)
  const { data, isPlaceholderData, error } = useQuery({
    queryKey: ["ac-setup", id, version, changes],
    queryFn: ({ signal }) =>
      unwrap(
        api.POST("/api/projects/{id}/measurements/ac/setup", {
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
  const run = useRun<AcResult>("ac", id, (version, changes, signal) =>
    unwrap(
      api.POST("/api/projects/{id}/measurements/ac", {
        params: { path: { id } },
        body: { version, changes, cutoff: reference },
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
  const pending = draft?.pendingOf({ type: "set_ac", ac: null })
  const edit = pending?.change.edit
  const ac = (edit?.type === "set_ac" ? edit.ac : null) ?? setup?.ac
  const pendingChannels = draft?.pendingOf({
    type: "set_ac_channels",
    channels: null,
  })
  const channelsEdit = pendingChannels?.change.edit
  const channels =
    (channelsEdit?.type === "set_ac_channels" ? channelsEdit.channels : null) ??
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

  function standingOf(result: AcResult): Standing {
    if (isStuck || (isFresh && data.inputs !== result.inputs)) {
      return "old"
    }
    return isFresh ? "current" : "unknown"
  }
  const standing = run.result ? standingOf(run.result) : "current"
  const start =
    version !== undefined && !isStuck && problems.length === 0
      ? () => run.start(version, changes)
      : null

  const isCutoffKnown = run.result !== null && hasCutoff(run.result, reference)

  // Something else to look at in the same circuit: somebody asked for this measurement already, so it goes on by itself.
  const wanted = JSON.stringify([channels.map(keyOf), reference])
  const askedFor = useRef<string>(null)
  const isIncomplete =
    isInUse &&
    isFresh &&
    run.result !== null &&
    standing === "current" &&
    run.progress === null &&
    !(hasAll(run.result, channels) && isCutoffKnown)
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
    ac,
    /** Changes how it is measured. Null when that is not possible. */
    change:
      draft && ac && version !== undefined
        ? (update: Partial<AcData>) =>
            draft.set(version, { type: "set_ac", ac: { ...ac, ...update } })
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
        ? (next: AcChannel[]) =>
            draft.set(version, { type: "set_ac_channels", channels: next })
        : null,
    /** What the −3 dB points are measured from. */
    cutoff,
    changeCutoff: (update: Partial<CutoffChoice>) =>
      changeCutoff((current) => ({ ...current, ...update })),
    /** Whether the result has the −3 dB points that are asked for now. */
    hasCutoffs: reference !== null && isCutoffKnown,
    run,
    start,
    standing,
  }
}

export type AcState = ReturnType<typeof useAcState>
