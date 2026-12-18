import { useState } from "react"

import type { Standing } from "@/chart/ChartPanel"
import { isBlocked } from "@/drafts/useDraft"
import { useStored } from "@/settings/useStored"
import {
  swapped,
  type SwappedAxis,
  type SweepChannel,
  type SweepData,
  type SweepResult,
} from "@/viewer/simulation/sweep/sweep"
import { useSweepRun, useSweepSetup } from "@/viewer/simulation/sweep/useSweep"
import type { Project } from "@/viewer/useProject"

const noChannels: SweepChannel[] = []
const noMemory: SwappedAxis[] = []

/** How the sweep and the channels of a project are set, what was measured, and whether that still counts. */
export function useSweepState({ id, version, changes, draft }: Project) {
  const { data, isPlaceholderData, error } = useSweepSetup(id, version, changes)
  const isFresh = data !== undefined && !isPlaceholderData
  // Without an answer the last one stays, so that everything is still there to change.
  const [last, setLast] = useState(data)
  if (data && data !== last) {
    setLast(data)
  }
  const setup = data ?? last
  const run = useSweepRun(id)

  // What somebody just chose shows at once, also when it cannot be done.
  const pending = draft?.pendingOf({ type: "set_sweep", sweep: null })
  const edit = pending?.change.edit
  const sweep = (edit?.type === "set_sweep" ? edit.sweep : null) ?? setup?.sweep
  const pendingChannels = draft?.pendingOf({
    type: "set_channels",
    channels: null,
  })
  const channelsEdit = pendingChannels?.change.edit
  const channels =
    (channelsEdit?.type === "set_channels" ? channelsEdit.channels : null) ??
    setup?.channels ??
    noChannels

  const pendingAlong = draft?.pendingOf({ type: "set_x_axis", x: null })
  const alongEdit = pendingAlong?.change.edit
  const along =
    alongEdit?.type === "set_x_axis" ? alongEdit.x : (setup?.bench.x ?? null)

  const change =
    draft && sweep && version !== undefined
      ? (update: Partial<SweepData>) =>
          draft.set(version, {
            type: "set_sweep",
            sweep: { ...sweep, ...update },
          })
      : null

  // Remembered for as long as it counts, also when the page is opened again.
  const [memory, remember] = useStored(`sweep.swap.${id}`, noMemory)
  function swap() {
    if (change && sweep) {
      const next = swapped(sweep, memory)
      remember(() => next.memory)
      change(next.sweep)
    }
  }

  const isStuck = pending !== undefined && isBlocked(pending)
  const problems = !isFresh
    ? []
    : data.problem
      ? [data.problem]
      : data.missing.map(({ message }) => message)

  function standingOf(result: SweepResult): Standing {
    if (isStuck || (isFresh && data.inputs !== result.inputs)) {
      return "old"
    }
    return isFresh ? "current" : "unknown"
  }

  return {
    setup,
    isFresh,
    error,
    sweep,
    isEnabled: sweep?.isEnabled ?? false,
    /** Changes the sweep. Null when that is not possible. */
    change,
    swap: change && sweep?.traces ? swap : null,
    memory,
    pending,
    /** Whether somebody has to choose before it counts. */
    isStuck,
    /** Why it cannot be measured. */
    problems,
    channels,
    pendingChannels,
    changeChannels:
      draft && version !== undefined
        ? (next: SweepChannel[]) =>
            draft.set(version, { type: "set_channels", channels: next })
        : null,
    /** The reading along x. Null: the parameter of the sweep. */
    along,
    changeAlong:
      draft && version !== undefined
        ? (next: SweepChannel | null) =>
            draft.set(version, { type: "set_x_axis", x: next })
        : null,
    run,
    // Leaving a field by the click on Run changes the sweep. Then nothing is known of it yet, and the backend says it.
    start:
      version !== undefined && !isStuck && problems.length === 0
        ? () => run.start(version, changes)
        : null,
    /** Whether the result is of what is set now. Until the backend says so, it is not to be read. */
    standing: run.result ? standingOf(run.result) : "current",
  }
}

export type SweepState = ReturnType<typeof useSweepState>
