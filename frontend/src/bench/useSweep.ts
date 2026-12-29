import { useEffect, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import { unwrap, type Schemas } from "@/api/client"
import { eventsOf } from "@/api/events"
import type { Sample } from "@/bench/instruments/formula"
import type { SweepProgress } from "@/bench/instruments/sweepers"
import type { Change } from "@/drafts/draft"

interface Running {
  /** Its name. */
  sweeper: string
  progress: SweepProgress
}

/**
 * Runs the sweeper of the bench. The backend goes through its range and says what the instruments read at every step.
 * What changes on the bench meanwhile counts from the next run on.
 * @param onSamples Gets what the instruments read at the steps that were measured since the time before.
 */
export function useSweep(
  projectId: string,
  onSamples: (samples: Sample[]) => void
) {
  const api = useApi()
  const [running, setRunning] = useState<Running | null>(null)
  const [failure, setFailure] = useState<{
    sweeper: string
    message: string
  } | null>(null)

  const latest = useRef(onSamples)
  useEffect(() => {
    latest.current = onSamples
  })
  const controller = useRef<AbortController | null>(null)
  const stop = () => {
    controller.current?.abort()
    setRunning(null)
  }
  useEffect(() => () => controller.current?.abort(), [projectId])

  /** Until it ended, or was stopped. */
  async function run(sweeper: string, version: number, changes: Change[]) {
    controller.current?.abort()
    const { signal } = (controller.current = new AbortController())
    setFailure(null)
    setRunning({ sweeper, progress: { done: 0, total: null } })
    try {
      const problems: string[] = []
      let isComplete = false
      const stream = await unwrap(
        api.POST("/api/projects/{id}/measurements/operating-point/sweep", {
          params: { path: { id: projectId } },
          body: { version, changes },
          parseAs: "stream",
          signal,
        })
      )
      const events = eventsOf<Schemas["RunProgress"]>(
        stream as ReadableStream<Uint8Array<ArrayBuffer>>
      )
      for await (const { done, total, points } of events) {
        if (signal.aborted) return
        setRunning({ sweeper, progress: { done, total } })
        latest.current(
          points.flatMap(({ readings }) => (readings ? [readings] : []))
        )
        problems.push(...points.flatMap(({ problem }) => problem ?? []))
        isComplete = done === total
      }
      if (signal.aborted) return
      if (!isComplete) throw new Error("The measurement was broken off.")
      if (problems.length > 0) {
        throw new Error(
          `Steps that could not be measured: ${problems.length}. ${problems[0]}`
        )
      }
    } catch (error) {
      if (signal.aborted) return
      setFailure({ sweeper, message: (error as Error).message })
    }
    setRunning(null)
  }

  return {
    running,
    failureOf: (sweeper: string) =>
      failure?.sweeper === sweeper ? failure.message : null,
    run,
    stop,
  }
}
