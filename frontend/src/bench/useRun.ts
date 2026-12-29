import { useMemo, useState } from "react"

import {
  plotReadingsOf,
  sampleOf,
  type Plotter,
  type PlotReading,
} from "@/bench/instruments/plotters"
import {
  evaluate,
  isUsed,
  problemText,
  settingsOf,
  sweeperNow,
  type Setting,
} from "@/bench/instruments/settings"
import {
  problemOf,
  valueNameOf,
  type Sweeper,
} from "@/bench/instruments/sweepers"
import { useOperatingPoint, type BenchSetup } from "@/bench/useMeasurement"
import { usePlots } from "@/bench/usePlots"
import { useSweep } from "@/bench/useSweep"
import type { Change } from "@/drafts/draft"

const noSettings: Setting[] = []
const noReadings: PlotReading[] = []
const noPlotters: Plotter[] = []
const noSweepers: Sweeper[] = []

/**
 * Measures the bench. A run is once as everything is set, or along the sweeper when a formula uses it. After the first
 * one, every change is measured too. What the instruments read goes to the plotters.
 * @param isOldSetup Whether the setup is still that of before the last changes.
 */
export function useRun(
  projectId: string,
  version: number | undefined,
  changes: Change[],
  setup: BenchSetup | undefined,
  isOldSetup: boolean
) {
  // How many times it ran by hand. Zero as long as nothing was measured.
  const [run, setRun] = useState(0)
  // After a sweep the instruments read what they are set to. That is no run, so the plotters get no point for it.
  const [hasSwept, setHasSwept] = useState(false)
  const hasRun = run > 0 || hasSwept

  const sweepers = setup?.sweepers ?? noSweepers
  const settings = useMemo(
    () => (setup ? settingsOf(setup) : noSettings),
    [setup]
  )
  const plotReadings = useMemo(
    () => (setup ? plotReadingsOf(setup) : noReadings),
    [setup]
  )
  const evaluation = useMemo(() => evaluate(settings), [settings])
  const hasProblem = Object.keys(evaluation.problems).length > 0
  // The setup of before says nothing about these changes: a sweeper would be plotted at its old value.
  const canMeasure = setup !== undefined && !isOldSetup && !hasProblem

  const measured = useOperatingPoint(
    projectId,
    version,
    changes,
    hasRun && canMeasure
  )
  const result = hasRun && !hasProblem ? measured.data : undefined
  // Not while the last measurement is still shown for a setup that has changed since.
  const now = measured.isPlaceholderData ? undefined : result?.measurement
  const sample = useMemo(
    () =>
      now?.readings
        ? sampleOf(
            now.readings,
            now.temperature,
            Object.fromEntries(
              sweepers
                .map(({ name }) => valueNameOf(name))
                .map((name) => [name, evaluation.values[name]])
            )
          )
        : null,
    [now, sweepers, evaluation]
  )
  const plots = usePlots(
    projectId,
    run,
    run > 0 ? sample : null,
    setup?.plotters ?? noPlotters,
    plotReadings
  )
  const sweep = useSweep(projectId, plots.record)

  function start() {
    const used = sweepers
      .filter(({ name }) => isUsed(evaluation, valueNameOf(name)))
      .map((sweeper) => sweeperNow(sweeper, evaluation))
      .find((sweeper) => sweeper !== null && problemOf(sweeper) === null)
    if (used) {
      void sweep.run(used.name, version!, changes).then(() => setHasSwept(true))
      return
    }
    setRun(run + 1)
    // The first run measures by itself.
    if (hasRun && canMeasure) void measured.refetch()
  }

  return {
    start,
    /** Whoever changes what drives the circuit wants to see what it does, also before the first run. */
    startFirst: () => {
      if (run === 0) setRun(1)
    },
    sweep,
    plots,
    plotReadings,
    settings,
    evaluation,
    /** With the drawing. Undefined while nothing is measured. */
    result,
    failure: hasRun ? measured.error : null,
    /** Why nothing is measured, or what was measured counts for nothing. */
    problem: !hasRun
      ? null
      : hasProblem
        ? `Nothing is measured. ${problemText(evaluation.problems)}`
        : result && result.measurement.status !== "valid"
          ? result.measurement.missing
              .map(({ message }) => message)
              .join(" ") || result.measurement.problem
          : null,
  }
}
