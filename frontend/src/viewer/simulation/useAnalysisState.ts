import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import type { Standing } from "@/chart/ChartPanel"
import type { Change } from "@/drafts/draft"
import { isBlocked } from "@/drafts/useDraft"
import { useCompletion } from "@/viewer/simulation/useCompletion"
import { useRun } from "@/viewer/simulation/useRun"
import type { Project } from "@/viewer/useProject"

type Edit = Change["edit"]

/** What the backend says of an analysis before it is measured. */
interface Setup<TChannel> {
  /** Says whether a result is of what is set now. */
  inputs: string
  missing: { message: string }[]
  problem: string | null
  channels: TChannel[]
}

/** What is different for every analysis with an axis of its own. */
interface Analysis<TSettings, TChannel, TSetup, TResult> {
  /** Its name in the cache. */
  kind: string
  askSetup: (
    version: number,
    changes: Change[],
    signal: AbortSignal
  ) => Promise<TSetup>
  /** Gives the answer as a stream. */
  measure: (
    version: number,
    changes: Change[],
    signal: AbortSignal
  ) => Promise<unknown>
  settingsOf: (setup: TSetup) => TSettings
  /** Changes how it is measured. */
  settingsEdit: {
    make: (settings: TSettings | null) => Edit
    read: (edit: Edit) => TSettings | null
  }
  channelsEdit: {
    make: (channels: TChannel[] | null) => Edit
    read: (edit: Edit) => TChannel[] | null
  }
  /** What has to be measured for a channel: another look at the same needs no new measurement. */
  keyOf: (channel: TChannel) => string
  hasAll: (result: TResult, channels: TChannel[]) => boolean
  /** More that is asked of the measurement besides the channels, and whether a result has it. */
  extra?: {
    wanted: (setup: TSetup | undefined) => unknown
    isIn: (result: TResult, setup: TSetup | undefined) => boolean
  }
}

/** How an analysis of a project is set, what was measured, and whether that still counts. */
export function useAnalysisState<
  TSettings extends object,
  TChannel,
  TSetup extends Setup<TChannel>,
  TResult extends { inputs: string },
>(
  { id, version, changes, draft }: Project,
  isInUse: boolean,
  analysis: Analysis<TSettings, TChannel, TSetup, TResult>
) {
  const { kind, settingsEdit, channelsEdit, hasAll, extra } = analysis
  const { data, isPlaceholderData, error } = useQuery({
    queryKey: [`${kind}-setup`, id, version, changes],
    queryFn: ({ signal }) => analysis.askSetup(version!, changes, signal),
    enabled: isInUse && version !== undefined,
    staleTime: Infinity,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === id ? previous : undefined,
  })
  const run = useRun<TResult>(kind, id, analysis.measure)
  const isFresh = data !== undefined && !isPlaceholderData
  // Without an answer the last one stays, so that everything is still there to change.
  const [last, setLast] = useState(data)
  if (data && data !== last) {
    setLast(data)
  }
  const setup = data ?? last

  // What somebody just chose shows at once, also when it cannot be done.
  const pending = draft?.pendingOf(settingsEdit.make(null))
  const settings =
    (pending && settingsEdit.read(pending.change.edit)) ??
    (setup && analysis.settingsOf(setup))
  const pendingChannels = draft?.pendingOf(channelsEdit.make(null))
  const channels =
    (pendingChannels && channelsEdit.read(pendingChannels.change.edit)) ??
    setup?.channels ??
    (none as TChannel[])

  const isStuck = pending !== undefined && isBlocked(pending)
  const problems = !isFresh
    ? []
    : data.missing.length > 0
      ? data.missing.map(({ message }) => message)
      : data.problem
        ? [data.problem]
        : []

  function standingOf(result: TResult): Standing {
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

  // Something else to look at in the same circuit: somebody asked for this measurement already, so it goes on by itself.
  const isIncomplete = run.result !== null && !hasAll(run.result, channels)
  const lacksExtra =
    run.result !== null && extra?.isIn(run.result, data) === false
  useCompletion(
    isIncomplete || lacksExtra,
    isInUse && isFresh && standing === "current" && run.progress === null,
    JSON.stringify([channels.map(analysis.keyOf), extra?.wanted(data)]),
    start
  )

  return {
    setup,
    isFresh,
    error,
    settings,
    /** Changes how it is measured. Null when that is not possible. */
    change:
      draft && settings && version !== undefined
        ? (update: Partial<TSettings>) =>
            draft.set(version, settingsEdit.make({ ...settings, ...update }))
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
        ? (next: TChannel[]) => draft.set(version, channelsEdit.make(next))
        : null,
    run,
    start,
    standing,
    /** Whether a channel looks at something that the result does not have. */
    isIncomplete,
    /** Whether it does not have the extra that is asked for now. */
    lacksExtra,
  }
}

const none: never[] = []
