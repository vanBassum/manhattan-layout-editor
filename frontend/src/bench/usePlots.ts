import { useCallback, useEffect, useRef } from "react"

import type { Sample } from "@/bench/instruments/formula"
import {
  axesOf,
  type Plotter,
  type PlotReading,
} from "@/bench/instruments/plotters"
import { useStored } from "@/settings/useStored"

/** By the name of the plotter. */
type Samples = Record<string, Sample[]>

const noPlots: Samples = {}
const noSamples: Sample[] = []

/**
 * What the plotters of a project measured. After a run, each gets a sample when its X or Y has another value than
 * before. A sample has all readings, so other axes show what was measured before as well. This browser
 * remembers them: they are not part of the design.
 * @param run Which run it is: another one measures a cleared plot again.
 * @param now What the instruments read. Null while that is not known.
 */
export function usePlots(
  projectId: string,
  run: number,
  now: Sample | null,
  plotters: Plotter[],
  readings: PlotReading[]
) {
  const [samples, change, isStored] = useStored(
    `bench.plots.${projectId}`,
    noPlots
  )

  const record = useCallback(
    (now: Sample) =>
      change((all) =>
        plotters.reduce((all, plotter) => {
          const old = all[plotter.name] ?? noSamples
          return isNewPoint(plotter, readings, old.at(-1), now)
            ? { ...all, [plotter.name]: [...old, now] }
            : all
        }, all)
      ),
    [plotters, readings, change]
  )

  // What was looked at last, so that a cleared plot stays empty until something changes or runs again.
  const seen = useRef<string | null>(null)
  useEffect(() => {
    if (!now) return
    const what = JSON.stringify([
      run,
      now,
      plotters.map(({ x, y, series }) => [x, y, series]),
    ])
    if (what === seen.current) return
    seen.current = what
    record(now)
  }, [run, now, plotters, record])

  return {
    /** False when the browser has no room for them: then they are gone when the page loads again. */
    isStored,
    /** For what is not measured by a run, such as a step of a sweep. */
    record,
    samplesOf: (plotter: string) => samples[plotter] ?? noSamples,
    clear: (plotter: string) =>
      change((all) => ({ ...all, [plotter]: noSamples })),
    clearAll: () => change(() => noPlots),
    /** An instrument is called otherwise: the plotter itself, or one that was read. */
    rename: (from: string, to: string) =>
      change((all) =>
        Object.fromEntries(
          Object.entries(all).map(([plotter, samples]) => [
            plotter === from ? to : plotter,
            samples.map((sample) => withInstrument(sample, from, to)),
          ])
        )
      ),
  }
}

/** Whether X, Y or the series has another value than in the last sample. Without a value for all there is no point. */
function isNewPoint(
  plotter: Plotter,
  readings: PlotReading[],
  last: Sample | undefined,
  now: Sample
): boolean {
  const { pointOf } = axesOf(plotter, readings)
  if (!pointOf) return false
  const point = pointOf(now)
  if (!point) return false
  const before = last && pointOf(last)
  return (
    point.x !== before?.x ||
    point.y !== before.y ||
    point.series !== before.series
  )
}

const withInstrument = (sample: Sample, from: string, to: string): Sample =>
  Object.fromEntries(
    Object.entries(sample).map(([name, value]) => [
      name.startsWith(`${from}.`) ? to + name.slice(from.length) : name,
      value,
    ])
  )
