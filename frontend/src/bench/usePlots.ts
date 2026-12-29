import { useEffect, useState } from "react"

import type { Sample } from "@/bench/instruments/formula"
import { useStored } from "@/settings/useStored"

/** By the name of the plotter. */
type Samples = Record<string, Sample[]>

const noPlots: Samples = {}
const noSamples: Sample[] = []

/**
 * What the plotters of a project recorded. While one records, it gets a sample every time that something else is
 * measured. A sample has all readings, so other axes show what was recorded before as well. This browser remembers
 * them: they are not part of the design.
 * @param now What the instruments read. Null while nothing is measured.
 */
export function usePlots(projectId: string, now: Sample | null) {
  const [samples, change] = useStored(`bench.plots.${projectId}`, noPlots)
  const [recording, setRecording] = useState<string[]>([])

  // As text, so that measuring the same again is no change.
  const text = now && JSON.stringify(now)
  useEffect(() => {
    if (text === null || recording.length === 0) return
    const sample = JSON.parse(text) as Sample
    change((all) =>
      recording.reduce(
        (all, name) => ({ ...all, [name]: withSample(all[name], sample) }),
        all
      )
    )
  }, [text, recording, change])

  return {
    samplesOf: (plotter: string) => samples[plotter] ?? noSamples,
    isRecording: (plotter: string) => recording.includes(plotter),
    toggle: (plotter: string) =>
      setRecording((now) =>
        now.includes(plotter)
          ? now.filter((name) => name !== plotter)
          : [...now, plotter]
      ),
    stop: (plotter: string) =>
      setRecording((now) => now.filter((name) => name !== plotter)),
    clear: (plotter: string) =>
      change((all) => ({ ...all, [plotter]: noSamples })),
    /** An instrument is called otherwise: the plotter itself, or one that was read. */
    rename: (from: string, to: string) => {
      // The same list when no plotter is renamed: another one would record what the source read under its old name.
      setRecording((now) =>
        now.includes(from)
          ? now.map((name) => (name === from ? to : name))
          : now
      )
      change((all) =>
        Object.fromEntries(
          Object.entries(all).map(([plotter, samples]) => [
            plotter === from ? to : plotter,
            samples.map((sample) => withInstrument(sample, from, to)),
          ])
        )
      )
    },
  }
}

/** Not twice the same after each other: only a change is a new point. */
function withSample(samples: Sample[] = noSamples, sample: Sample): Sample[] {
  const last = samples.at(-1)
  return last && isSame(last, sample) ? samples : [...samples, sample]
}

const isSame = (a: Sample, b: Sample) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([name, value]) => b[name] === value)

const withInstrument = (sample: Sample, from: string, to: string): Sample =>
  Object.fromEntries(
    Object.entries(sample).map(([name, value]) => [
      name.startsWith(`${from}.`) ? to + name.slice(from.length) : name,
      value,
    ])
  )
