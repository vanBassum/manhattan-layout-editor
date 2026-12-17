import type { ChartData } from "@/chart/types"
import {
  valuesOf,
  type AcChannel,
  type AcResult,
} from "@/viewer/simulation/ac/ac"
import {
  chartOfChannels,
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"

/** What a chart shows of a result: the curve of every channel and every trace that is in sight, over the frequency. */
export const chartOf = (
  result: AcResult,
  channels: AcChannel[],
  shown: ShownChannel[],
  hiddenTraces: ReadonlySet<number>,
  isDark: boolean
): ChartData => ({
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
})

/** The largest value of each channel, without its sign. Null when it was not measured. */
export const sizesOf = (
  result: AcResult | null,
  channels: AcChannel[]
): (number | null)[] =>
  channels.map((channel) => {
    let most = 0
    for (let k = 0; result && k < (result.traces?.values.length ?? 1); k++) {
      for (const value of valuesOf(result, channel, k) ?? []) {
        most = Math.max(most, Math.abs(value ?? 0))
      }
    }
    return most || null
  })

/** Something to know about the curves, once for all traces that it counts for. */
export interface AcNote {
  text: string
  /** Such as "50 °C, 75 °C". Null when there is only one trace. */
  traces: string | null
  isFailure: boolean
}

/** Why a trace is missing, and what can be wrong with those that are there. */
export function notesOf({
  failed,
  responses,
  notes,
  traces,
}: AcResult): AcNote[] {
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
    ...notes.map((note) => ({ ...note, isFailure: false })),
  ]
  return [...new Set(all.map(({ text }) => text))].map((text) => {
    const same = all.filter((note) => note.text === text)
    return {
      text,
      isFailure: same[0].isFailure,
      traces: traces
        ? [...new Set(same.map(({ trace }) => trace))]
            .map((trace) => rowOf(traces.values[trace], traces.unit))
            .join(", ")
        : null,
    }
  })
}
