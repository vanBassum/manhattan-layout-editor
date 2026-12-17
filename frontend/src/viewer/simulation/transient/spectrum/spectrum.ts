import type { Schemas } from "@/api/client"
import { allX } from "@/chart/ownX"
import type { Range } from "@/chart/range"
import type { ChartCallout, ChartData } from "@/chart/types"
import { quantity } from "@/components/quantity"
import {
  chartOfChannels,
  scaleOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { gathered, type Note } from "@/viewer/simulation/notes"
import type { TransientResult } from "@/viewer/simulation/transient/transient"

export type SpectrumData = Schemas["SpectrumData"]
export type SpectrumStretch = Schemas["SpectrumStretch"]
export type SpectrumProblem = Schemas["SpectrumProblem"]
export type CurveSpectrum = Schemas["CurveSpectrum"]
export type WindowName = NonNullable<SpectrumStretch["window"]>

export const windowNames: Record<WindowName, string> = {
  blackmanHarris: "Blackman-Harris",
  hann: "Hann",
  rectangular: "Rectangular",
}

/** So many bins two frequencies have to be apart to be seen as two. */
export const binsToTellApart: Record<WindowName, number> = {
  blackmanHarris: 3,
  hann: 2,
  rectangular: 1,
}

/** How high something is: against the fundamental, against 1 V, or as it is. */
export type Level = "dBc" | "absolute" | "rms"

export const levelNames: Record<Level, string> = {
  dBc: "dBc, to the fundamental",
  absolute: "dBV, or dB re 1 A",
  rms: "V RMS, or A RMS",
}

/** How somebody looks at a spectrum. That changes no number. */
export interface SpectrumLook {
  level: Level
  hasHarmonics: boolean
  hasPeaks: boolean
  hasDirect: boolean
}

export const usualLook: SpectrumLook = {
  level: "dBc",
  hasHarmonics: true,
  hasPeaks: false,
  hasDirect: false,
}

/** The unit that a reading is shown in. Undefined when it has no spectrum. */
export function unitAt(
  level: Level,
  unit: string | undefined
): string | undefined {
  if (unit !== "V" && unit !== "A") {
    return undefined
  }
  if (level === "dBc") {
    return "dBc"
  }
  if (level === "rms") {
    return unit
  }
  return unit === "V" ? "dBV" : "dB re 1 A"
}

/** A level to draw. Null when there is nothing to count from, or nothing at all. */
function levelOf(
  value: number,
  { reference }: CurveSpectrum,
  level: Level
): number | null {
  if (level === "rms") {
    return value
  }
  const from = level === "dBc" ? reference?.rms : 1
  return from && value > 0 ? 20 * Math.log10(value / from) : null
}

/** Null when it has none: a power, or a trace without a spectrum. */
export function spectrumOf(
  { readings, spectrum }: TransientResult,
  reading: string,
  trace: number
): CurveSpectrum | null {
  const place = readings.findIndex((each) => each.reading === reading)
  return spectrum?.traces[trace]?.curves[place] ?? null
}

/** Under what is known some room, so that it is seen where that ends. In dB. */
const roomBelow = 15
const roomAbove = 8
const lineEvery = 20
const deepest = -160

interface Options {
  result: TransientResult
  /** Their unit is that of the level. */
  shown: ShownChannel[]
  look: SpectrumLook
  hiddenTraces: ReadonlySet<number>
  isDark: boolean
}

/** What a chart shows of the spectra: every channel and every trace that is in sight. */
export function chartOfSpectrum({
  result,
  shown,
  look: { level, hasHarmonics, hasPeaks, hasDirect },
  hiddenTraces,
  isDark,
}: Options): ChartData {
  const traces = result.spectrum?.traces ?? []
  const isShown = (trace: number) =>
    !result.traces || !hiddenTraces.has(result.traces.values[trace])
  const seen = shown
    .filter(({ look, unit }) => !look.isHidden && unit !== undefined)
    .flatMap((channel) =>
      traces.flatMap((_, trace) => {
        const spectrum = isShown(trace)
          ? spectrumOf(result, channel.key, trace)
          : null
        return spectrum ? [{ channel, trace, spectrum }] : []
      })
    )

  /** In decibels: from a bit above the highest line to a bit under what is known. */
  function rangeIn(unit: string): Range {
    const own = seen.filter(({ channel }) => channel.unit === unit)
    const heights = (pick: (spectrum: CurveSpectrum) => number | null) =>
      own.flatMap(({ spectrum }) => {
        const value = pick(spectrum)
        const height = value === null ? null : levelOf(value, spectrum, level)
        return height === null ? [] : [height]
      })
    const top = Math.max(
      ...heights(({ reference, direct }) =>
        Math.max(reference?.rms ?? 0, hasDirect ? Math.abs(direct) : 0)
      )
    )
    if (!Number.isFinite(top)) {
      return [deepest, 0]
    }
    const bottom = Math.min(top - 60, ...heights(({ limit }) => limit))
    const line = (value: number) => lineEvery * Math.floor(value / lineEvery)
    return [
      Math.max(line(bottom - roomBelow), line(top + deepest)),
      top + roomAbove,
    ]
  }

  const { curves, scales } = chartOfChannels(
    shown.map((channel) => ({
      ...channel,
      axis:
        level === "rms" || channel.unit === undefined
          ? undefined
          : { range: rangeIn(channel.unit) },
      xOf: (trace: number) =>
        hasDirect ? [0, ...traces[trace].hertz] : traces[trace].hertz,
      valuesOf: (trace: number) => {
        const spectrum = spectrumOf(result, channel.key, trace)
        return (
          spectrum && [
            ...(hasDirect
              ? [levelOf(Math.abs(spectrum.direct), spectrum, level)]
              : []),
            ...spectrum.values.map((value) => levelOf(value, spectrum, level)),
          ]
        )
      },
      namesOf: (trace: number) => {
        const spectrum = spectrumOf(result, channel.key, trace)
        return (spectrum ? placesIn(spectrum, traces[trace].stretch) : [])
          .map(({ hertz, name }) => ({
            index: nearest(traces[trace].hertz, hertz) + (hasDirect ? 1 : 0),
            text: name ?? "Peak",
          }))
          .sort((a, b) => a.index - b.index)
      },
    })),
    result.traces,
    hiddenTraces,
    isDark
  )

  // Two channels with the same fundamental have one name at one place.
  const callouts: ChartCallout[] = []
  for (const { channel, trace, spectrum } of seen) {
    for (const { hertz, rms, name } of placesIn(
      spectrum,
      traces[trace].stretch
    )) {
      const y = levelOf(rms, spectrum, level)
      const text =
        name?.startsWith("H") && name !== "H1" ? name : quantity(hertz, "Hz")
      if (
        y !== null &&
        (name ? hasHarmonics : hasPeaks) &&
        !callouts.some((other) => other.x === hertz && other.text === text)
      ) {
        callouts.push({ curve: `${channel.key} ${trace}`, x: hertz, y, text })
      }
    }
  }

  const first = scales[0]
  const limits = seen.flatMap(({ channel, spectrum }) =>
    scaleOf(channel) === first?.id && spectrum.limit !== null
      ? [levelOf(spectrum.limit, spectrum, level) ?? deepest]
      : []
  )
  const all = allX(
    curves.length > 0 ? curves.flatMap(({ x }) => (x ? [x] : [])) : [[0, 1]]
  )
  const highest = Math.max(
    all[all.length - 1],
    ...traces.map(({ stretch }) => stretch?.upTo ?? 0)
  )
  return {
    x: {
      label: "Frequency",
      unit: "Hz",
      values: all,
      // The last harmonic is at the very end, and has to be seen too.
      range: [0, highest * 1.04],
    },
    curves,
    scales,
    marks: [],
    callouts,
    // With several traces they would be on top of each other: then only those of the curve that is pointed at.
    hasCalloutNames: !result.traces,
    areCalloutsSmall: true,
    floor:
      limits.length > 0 && level !== "rms"
        ? {
            scale: first.id,
            value: Math.max(...limits),
            name: "Numerical floor",
            help: {
              title: "Numerical floor",
              text: "Below this line the spectrum cannot be told apart from the error of the calculation. That is known from calculating everything once more with half the steps. It is no noise: the parts in the model make none.",
            },
          }
        : undefined,
  }
}

/** Where it has something to point at: the fundamental, the harmonics above the limit, other signals, and then other peaks. */
function placesIn(
  { reference, harmonics, peaks }: CurveSpectrum,
  stretch: SpectrumStretch | null
): { hertz: number; rms: number; name: string | null }[] {
  const isTone = (hertz: number) =>
    stretch?.tones.some((tone) => Math.abs(tone / hertz - 1) < 1e-6)
  return [
    ...(reference
      ? [{ ...reference, name: harmonics.length > 0 ? "H1" : "Signal" }]
      : []),
    ...harmonics.flatMap(({ number, hertz, rms }) =>
      rms === null ? [] : [{ hertz, rms, name: `H${number}` }]
    ),
    ...peaks
      .filter(
        ({ hertz, harmonic }) => harmonic === null && hertz !== reference?.hertz
      )
      .map(({ hertz, rms }) => ({
        hertz,
        rms,
        name: isTone(hertz) ? "Signal" : null,
      })),
  ]
}

function nearest(values: number[], value: number) {
  let best = 0
  values.forEach((each, k) => {
    if (Math.abs(each - value) < Math.abs(values[best] - value)) {
      best = k
    }
  })
  return best
}

/** How large each channel is, in the unit that it is shown in. Decibels are as large as their scale. */
export const sizesOfSpectrum = (
  result: TransientResult | null,
  shown: ShownChannel[],
  level: Level
): (number | null)[] =>
  shown.map(({ key, unit }) => {
    const rms = result && spectrumOf(result, key, 0)?.reference?.rms
    return unit === undefined || !rms ? null : level === "rms" ? rms : 100
  })

/** What there is to know before reading the spectra. What a button solves is not in it. */
export function notesOfSpectrum({
  spectrum,
  readings,
  traces,
  failed,
  transient,
}: TransientResult): Note[] {
  const hasFailed = new Set(failed.map(({ trace }) => trace))
  const notes = gathered(
    [
      ...failed.map(({ trace, reason }) => ({
        trace,
        text: reason,
        isFailure: true,
      })),
      ...(spectrum?.traces ?? []).flatMap(({ warnings, curves }, trace) =>
        hasFailed.has(trace)
          ? []
          : [
              ...warnings,
              ...curves.flatMap(
                (curve: CurveSpectrum | null, k) =>
                  curve?.warnings.map(
                    (text) => `${readings[k].reading}: ${text}`
                  ) ?? []
              ),
            ].map((text) => ({ trace, text, isFailure: false }))
      ),
    ],
    traces
  )
  return transient.isVerified === false
    ? [
        ...notes,
        {
          text: "The accuracy check is off, so it is not known down to where this can be trusted.",
          traces: null,
          isFailure: false,
          alike: [],
        },
      ]
    : notes
}

export const isUnsettled = ({ spectrum }: TransientResult) =>
  spectrum?.traces.some(({ curves }) =>
    curves.some((curve: CurveSpectrum | null) => curve?.isSettled === false)
  ) ?? false

/** The same settings, whether something is left out or null. */
export const isSame = (a: SpectrumData, b: SpectrumData) =>
  (["periods", "endsAt", "upTo", "window"] as const).every(
    (key) => (a[key] ?? null) === (b[key] ?? null)
  )
