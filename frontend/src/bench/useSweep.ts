import { useEffect, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import type { Sample } from "@/bench/instruments/formula"
import { sampleOf } from "@/bench/instruments/plotters"
import type { SweepProgress } from "@/bench/instruments/SweeperPanel"
import { changesToMeasure, type Setting } from "@/bench/instruments/settings"
import { problemOf, valuesOf, type Sweeper } from "@/bench/instruments/sweepers"
import {
  measureOperatingPoint,
  type OperatingPoint,
} from "@/bench/useMeasurement"
import type { Change } from "@/drafts/draft"

/** What is measured, as it is at this moment. */
interface Bench {
  version: number | undefined
  changes: Change[]
  settings: Setting[]
  /** Whether the settings are those of these changes, and not yet the ones before. */
  isSettled: boolean
  /** Gets what the instruments read at every step. */
  onSample: (sample: Sample) => void
}

interface Running {
  /** Its name. */
  sweeper: string
  /** What it sets, such as "IB.Current". */
  target: string
  progress: SweepProgress
  /** Null until the first step is measured. */
  measured: OperatingPoint | null
}

/**
 * Runs sweepers, one after the other: one measurement for each value. The value is only in what is measured: the
 * instrument keeps its own, so nothing has to be put back and there is nothing to undo. What else changes on the bench
 * meanwhile counts from the next step on.
 */
export function useSweep(projectId: string, bench: Bench) {
  const api = useApi()
  const [running, setRunning] = useState<Running | null>(null)
  const [failure, setFailure] = useState<{
    sweeper: string
    message: string
  } | null>(null)

  const latest = useRef(bench)
  useEffect(() => {
    if (bench.isSettled) latest.current = bench
  })
  const controller = useRef<AbortController | null>(null)
  const stop = () => {
    controller.current?.abort()
    setRunning(null)
  }
  useEffect(() => () => controller.current?.abort(), [projectId])

  async function measure(sweeper: Sweeper, value: number, signal: AbortSignal) {
    const { version, changes, settings } = latest.current
    const problem = problemOf(sweeper, settings)
    if (problem) throw new Error(problem)
    const measured = await measureOperatingPoint(
      api,
      projectId,
      version!,
      changesToMeasure(changes, version!, settings, {
        name: sweeper.target,
        value,
      }),
      signal
    )
    const { status, readings, missing, temperature } = measured.measurement
    if (status !== "valid" || !readings) {
      throw new Error(
        missing.map(({ message }) => message).join(" ") ||
          (measured.measurement.problem ?? "Nothing could be measured.")
      )
    }
    return { measured, sample: sampleOf(readings, temperature) }
  }

  async function run(sweepers: Sweeper[]) {
    controller.current?.abort()
    const { signal } = (controller.current = new AbortController())
    setFailure(null)
    for (const sweeper of sweepers) {
      if (!(await runOne(sweeper, signal))) return
    }
    setRunning(null)
  }

  /** @returns Whether it came to its end. */
  async function runOne(
    sweeper: Sweeper,
    signal: AbortSignal
  ): Promise<boolean> {
    const values = valuesOf(sweeper)
    try {
      for (const [k, value] of values.entries()) {
        const progress = { step: k + 1, steps: values.length, value }
        const step = { sweeper: sweeper.name, target: sweeper.target, progress }
        setRunning((before) => ({
          ...step,
          measured: before?.measured ?? null,
        }))
        const { measured, sample } = await measure(sweeper, value, signal)
        if (signal.aborted) return false
        latest.current.onSample(sample)
        setRunning({ ...step, measured })
      }
      return true
    } catch (error) {
      if (signal.aborted) return false
      setRunning(null)
      setFailure({ sweeper: sweeper.name, message: (error as Error).message })
      return false
    }
  }

  return {
    running,
    failureOf: (sweeper: string) =>
      failure?.sweeper === sweeper ? failure.message : null,
    /** Until the last one ended, or was stopped. */
    run,
    stop,
  }
}
