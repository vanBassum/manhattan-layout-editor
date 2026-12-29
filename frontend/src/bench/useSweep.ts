import { useEffect, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import type { Sample } from "@/bench/instruments/formula"
import { sampleOf } from "@/bench/instruments/plotters"
import type { SweepProgress } from "@/bench/instruments/SweeperPanel"
import {
  problemOf,
  valuesOf,
  type Sweeper,
  type Target,
} from "@/bench/instruments/sweepers"
import {
  measureOperatingPoint,
  type OperatingPoint,
} from "@/bench/useMeasurement"
import { noDraft, withChange, type Change } from "@/drafts/draft"

/** What is measured, as it is at this moment. */
interface Bench {
  version: number | undefined
  changes: Change[]
  targets: Target[]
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
 * Runs a sweeper: one measurement for each value, one after the other. The value is only in what is measured: the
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
    latest.current = bench
  })
  const controller = useRef<AbortController | null>(null)
  const stop = () => {
    controller.current?.abort()
    setRunning(null)
  }
  useEffect(() => () => controller.current?.abort(), [projectId])

  async function measure(sweeper: Sweeper, value: number, signal: AbortSignal) {
    const { version, changes, targets } = latest.current
    const problem = problemOf(sweeper, targets)
    if (problem) throw new Error(problem)
    const target = targets.find(({ name }) => name === sweeper.target)!
    const change = { edit: target.set(value), madeOn: version! }
    const measured = await measureOperatingPoint(
      api,
      projectId,
      version!,
      withChange({ ...noDraft, changes }, change).changes,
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

  async function run(sweeper: Sweeper) {
    controller.current?.abort()
    const { signal } = (controller.current = new AbortController())
    setFailure(null)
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
        if (signal.aborted) return
        latest.current.onSample(sample)
        setRunning({ ...step, measured })
      }
      setRunning(null)
    } catch (error) {
      if (signal.aborted) return
      setRunning(null)
      setFailure({ sweeper: sweeper.name, message: (error as Error).message })
    }
  }

  return {
    running,
    failureOf: (sweeper: string) =>
      failure?.sweeper === sweeper ? failure.message : null,
    run: (sweeper: Sweeper) => void run(sweeper),
    stop,
  }
}
