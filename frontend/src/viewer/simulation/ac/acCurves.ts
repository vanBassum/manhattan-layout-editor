import type { ChartCallout, ChartData } from "@/chart/types"
import { preciseQuantity, quantity } from "@/components/quantity"
import {
  cutoffOf,
  keyOf,
  valuesOf,
  type AcChannel,
  type AcResult,
} from "@/viewer/simulation/ac/ac"
import {
  chartOfChannels,
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"

interface Options {
  result: AcResult
  channels: AcChannel[]
  shown: ShownChannel[]
  hiddenTraces: ReadonlySet<number>
  /** Whether the −3 dB points show. */
  hasCutoffs: boolean
  isDark: boolean
}

/** What a chart shows of a result: the curve of every channel and every trace that is in sight, over the frequency. */
export const chartOf = ({
  result,
  channels,
  shown,
  hiddenTraces,
  hasCutoffs,
  isDark,
}: Options): ChartData => ({
  x: { label: "Frequency", unit: "Hz", values: result.frequencies },
  ...chartOfChannels(
    channels.map((channel, k) => ({
      ...shown[k],
      valuesOf: (trace) => valuesOf(result, channel, trace),
    })),
    result.traces,
    hiddenTraces,
    isDark
  ),
  marks: [],
  callouts: hasCutoffs ? calloutsOf(result, channels) : [],
})

const countOf = ({ traces }: AcResult) => traces?.values.length ?? 1

/** The reference of every gain, and everywhere that it is 3 dB less. A curve that is not in sight has none. */
const calloutsOf = (result: AcResult, channels: AcChannel[]): ChartCallout[] =>
  channels.flatMap((channel) =>
    Array.from({ length: countOf(result) }, (_, trace) => {
      const cutoff = cutoffOf(result, channel, trace)?.cutoff
      const curve = `${keyOf(channel)} ${trace}`
      return cutoff
        ? [
            {
              curve,
              y: cutoff.gain,
              text: `0 dB = ${quantity(cutoff.gain, "dB")} at ${quantity(cutoff.hertz, "Hz")}`,
            },
            ...cutoff.points.map((hertz) => ({
              curve,
              x: hertz,
              y: cutoff.level,
              text: `−3 dB at ${quantity(hertz, "Hz")}`,
            })),
          ]
        : []
    }).flat()
  )

/** Where in the result a point is, such as "1.259 kHz, C1 2.2 µF". */
export const describePoint = (
  { frequencies, traces }: AcResult,
  point: PickedPoint
) =>
  [
    preciseQuantity(frequencies[point.x], "Hz"),
    traces &&
      `${traces.name} ${rowOf(traces.values[point.trace], traces.unit)}`,
  ]
    .filter(Boolean)
    .join(", ")

/** The largest value of each channel, without its sign. Null when it was not measured. */
export const sizesOf = (
  result: AcResult | null,
  channels: AcChannel[]
): (number | null)[] =>
  channels.map((channel) => {
    let most = 0
    for (let k = 0; result && k < countOf(result); k++) {
      for (const value of valuesOf(result, channel, k) ?? []) {
        most = Math.max(most, Math.abs(value ?? 0))
      }
    }
    return most || null
  })

/** Something to know about the curves, once for all traces that it counts for. */
export interface AcNote {
  text: string
  /** Such as "50 °C, 75 °C" or "All 4 traces". Null when there is only one trace. */
  traces: string | null
  isFailure: boolean
  /** The same for other traces, with other numbers in it. */
  alike: { text: string; traces: string | null }[]
}

/** Such as "1.1 µF, 3.3 µF to 5.5 µF": three or more in a row are one. */
function namesOf(
  { values, unit }: NonNullable<AcResult["traces"]>,
  traces: number[]
): string {
  const name = (trace: number) => rowOf(values[trace], unit)
  if (values.length > 1 && traces.length === values.length) {
    return `All ${values.length} traces`
  }
  const rows: number[][] = []
  for (const trace of traces) {
    const last = rows.at(-1)
    if (last?.at(-1) === trace - 1) {
      last.push(trace)
    } else {
      rows.push([trace])
    }
  }
  return rows
    .map((row) =>
      row.length > 2
        ? `${name(row[0])} to ${name(row[row.length - 1])}`
        : row.map(name).join(", ")
    )
    .join(", ")
}

/** What a note says, whatever the numbers in it are. */
const kindOf = (text: string) =>
  text.replace(/-?\d+(\.\d+)?( ?[pnµmkMG]?(Hz|dB|°))?/g, "#")

/**
 * Why a trace is missing, and what can be wrong with those that are there.
 * @param gains The channels that show their −3 dB points: why those are not there is told too.
 */
export function notesOf(result: AcResult, gains: AcChannel[]): AcNote[] {
  const { failed, responses, traces } = result
  const all = [
    ...failed.map(({ trace, reason }) => ({
      trace,
      text: reason,
      isFailure: true,
    })),
    ...responses.flatMap((response) =>
      response.traces.flatMap((curves, trace) =>
        curves.warnings.map((text) => ({
          trace,
          text,
          isFailure: false,
        }))
      )
    ),
    ...gains.flatMap((channel) =>
      Array.from({ length: countOf(result) }, (_, trace) => {
        const found = cutoffOf(result, channel, trace)
        return [found?.cutoffProblem, ...(found?.cutoff?.notes ?? [])].flatMap(
          (text) => (text ? [{ trace, text, isFailure: false }] : [])
        )
      }).flat()
    ),
  ]
  const tracesOf = (text: string) => [
    ...new Set(
      all.filter((note) => note.text === text).map(({ trace }) => trace)
    ),
  ]
  const kinds = new Set(all.map(({ text }) => kindOf(text)))
  return [...kinds].map((kind) => {
    const notes = all.filter(({ text }) => kindOf(text) === kind)
    const [most, ...alike] = [...new Set(notes.map(({ text }) => text))]
      .map((text) => ({ text, of: tracesOf(text).sort((a, b) => a - b) }))
      .sort((a, b) => b.of.length - a.of.length)
      .map(({ text, of }) => ({ text, traces: traces && namesOf(traces, of) }))
    return { ...most, isFailure: notes[0].isFailure, alike }
  })
}
