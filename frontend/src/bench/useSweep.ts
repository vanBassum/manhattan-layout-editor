import { useEffect, useRef, useState } from "react"

import { useApi } from "@/api/ApiContext"
import type { Sample } from "@/bench/instruments/formula"
import { sampleOf } from "@/bench/instruments/plotters"
import { setSupply, type Supply } from "@/bench/instruments/supplies"
import type { SweepProgress } from "@/bench/instruments/SweeperPanel"
import {
  problemOf,
  targetsOf,
  valuesOf,
  type Sweeper,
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
  supplies: Supply[]
  /** Gets what the instruments read at every step. */
  onSample: (sample: Sample) => void
}

interface Running {
  /** Its name. */
  sweeper: string
  /** The name of the source that it sets. */
  supply: string
  progress: SweepProgress
  /** Null until the first step is measured. */
  measured: OperatingPoint | null
}

/**
 * Runs a sweeper: one measurement for each value, one after the other. The value is only in what is measured: the
 * source keeps its own, so nothing has to be put back and there is nothing to undo. What else changes on the bench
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
    const { version, changes, supplies } = latest.current
    const targets = targetsOf(supplies)
    const problem = problemOf(sweeper, targets)
    if (problem) throw new Error(problem)
    const { supply } = targets.find(({ name }) => name === sweeper.target)!
    const change = { edit: setSupply({ ...supply, value }), madeOn: version! }
    const measured = await measureOperatingPoint(
      api,
      projectId,
      version!,
      withChange({ ...noDraft, changes }, change).changes,
      signal
    )
    const { status, readings, missing } = measured.measurement
    if (status !== "valid" || !readings) {
      throw new Error(
        missing.map(({ message }) => message).join(" ") ||
          (measured.measurement.problem ?? "Nothing could be measured.")
      )
    }
    return { supply: supply.name, measured, sample: sampleOf(readings) }
  }

  async function run(sweeper: Sweeper) {
    controller.current?.abort()
    const { signal } = (controller.current = new AbortController())
    setFailure(null)
    const values = valuesOf(sweeper)
    try {
      for (const [k, value] of values.entries()) {
        const progress = { step: k + 1, steps: values.length, value }
        setRunning((before) => ({
          sweeper: sweeper.name,
          supply: before?.supply ?? "",
          measured: before?.measured ?? null,
          progress,
        }))
        const { supply, measured, sample } = await measure(
          sweeper,
          value,
          signal
        )
        if (signal.aborted) return
        latest.current.onSample(sample)
        setRunning({ sweeper: sweeper.name, supply, progress, measured })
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
