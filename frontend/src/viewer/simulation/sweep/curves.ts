import type {
  ChartCurve,
  ChartData,
  ChartMark,
  ChartScale,
} from "@/chart/types"
import { colorOf, shadeOf } from "@/chart/palette"
import { tooMuch } from "@/viewer/simulation/limits/limits"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"
import type { Look } from "@/viewer/simulation/sweep/looks"
import {
  titleOf,
  type SweepChannel,
  type SweepResult,
} from "@/viewer/simulation/sweep/sweep"

/** The lines from the bottom to the top of a scale that somebody sets. */
const divisions = 8

interface Options {
  result: SweepResult
  channels: SweepChannel[]
  looks: Look[]
  hiddenTraces: ReadonlySet<number>
  /** The reading of the channel whose axis comes first. */
  first: string | null
  isDark: boolean
}

/** What a chart shows of a result: a curve for every channel and every trace that is in sight. */
export function chartOf({
  result,
  channels,
  looks,
  hiddenTraces,
  first,
  isDark,
}: Options): ChartData {
  const length = result.x.values.length
  const traces = result.traces?.values ?? [null]
  const isFirst = (channel: SweepChannel) => Number(channel.reading === first)
  const shown = channels
    .map((channel, k) => ({
      channel,
      look: looks[k],
      column: result.columns.find(({ name }) => name === channel.reading),
    }))
    .filter(({ look, column }) => column && !look.isHidden)
    .sort((a, b) => isFirst(b.channel) - isFirst(a.channel))

  const warnedOf = (reading: string, trace: number) =>
    result.limits.exceeded
      .filter((limit) => limit.reading === reading)
      .flatMap(({ ranges }) => ranges)
      .filter(({ from }) => Math.floor(from / length) === trace)
      .map(({ from, to }): [number, number] => [from % length, to % length])

  const scales = new Map<string, ChartScale>()
  const curves: ChartCurve[] = []
  for (const { channel, look, column } of shown) {
    const { unit, values } = column!
    const color = colorOf(look.hue, isDark)
    const isOwn = look.perDivision !== null
    const scale = isOwn ? `own ${channel.reading}` : `auto ${unit}`
    if (isOwn) {
      const step = look.perDivision!
      scales.set(scale, {
        id: scale,
        label: titleOf(channel),
        unit,
        color,
        step,
        range: [look.offset, look.offset + divisions * step],
      })
    } else if (!scales.has(scale)) {
      scales.set(scale, {
        id: scale,
        label: kinds[unit] ?? "Value",
        unit,
      })
    }
    traces.forEach((trace, k) => {
      if (trace !== null && hiddenTraces.has(trace)) {
        return
      }
      const own = values.slice(k * length, (k + 1) * length)
      curves.push({
        id: `${channel.reading} ${k}`,
        scale,
        color: shadeOf(look.hue, k, traces.length, isDark),
        unit,
        values: channel.isAbsolute
          ? own.map((value) => value && Math.abs(value))
          : own,
        column: titleOf(channel),
        columnColor: color,
        row: trace === null ? null : rowOf(trace, result.traces!.unit),
        warned: warnedOf(channel.reading, k),
      })
    })
  }
  return {
    x: {
      label: result.x.name,
      unit: result.x.unit,
      values: result.x.values,
    },
    scales: [...scales.values()],
    curves,
    marks: [...marksOf(result), ...warningsOf(result, hiddenTraces)],
  }
}

/** How a trace is called in the table. */
export const rowOf = (value: number, unit: string) => `${value} ${unit}`

const kinds: Record<string, string> = {
  A: "Current",
  V: "Voltage",
  W: "Power",
}

/** The values of x without an answer, with the reasons. */
function marksOf({ failed, x, traces }: SweepResult): ChartMark[] {
  const reasons = new Map<number, string[]>()
  for (const { point, reason } of failed) {
    const index = point % x.values.length
    const trace = traces?.values[Math.floor(point / x.values.length)]
    const text =
      trace === undefined ? reason : `${trace} ${traces!.unit}: ${reason}`
    reasons.set(index, [...(reasons.get(index) ?? []), text])
  }
  const most = 3
  return [...reasons].map(([index, texts]) => ({
    index,
    text: texts.slice(0, most).join(" "),
  }))
}

/** Where parts get more than they can take, also those that no channel shows. Not of a trace that is hidden. */
const warningsOf = (
  { limits, x, traces }: SweepResult,
  hiddenTraces: ReadonlySet<number>
): ChartMark[] =>
  limits.exceeded.flatMap((limit) =>
    limit.ranges.flatMap((range) => {
      const length = x.values.length
      const trace = traces?.values[Math.floor(range.from / length)]
      return trace !== undefined && hiddenTraces.has(trace)
        ? []
        : [
            {
              index: range.from % length,
              to: range.to % length,
              text: [
                trace === undefined ? "" : `${rowOf(trace, traces!.unit)}, `,
                `${limit.part}: `,
                tooMuch(limit, range, range.from === range.to ? "" : "up to "),
              ].join(""),
              isWarning: true,
            },
          ]
    })
  )

/** The largest value of each channel, without its sign. Null when it was not measured. */
export const sizesOf = (
  result: SweepResult | null,
  channels: SweepChannel[]
): (number | null)[] =>
  channels.map(({ reading }) => {
    const column = result?.columns.find(({ name }) => name === reading)
    const size = column?.values.reduce<number>(
      (most, value) => Math.max(most, Math.abs(value ?? 0)),
      0
    )
    return size || null
  })

/** The place of a curve's trace among the values of the second parameter. 0 when there is no such parameter. */
export const traceOf = ({ traces }: SweepResult, { row }: ChartCurve) =>
  traces
    ? traces.values.findIndex((value) => rowOf(value, traces.unit) === row)
    : 0

/** The point at a place in the columns. */
export const pointOf = ({ x }: SweepResult, index: number): PickedPoint => ({
  x: index % x.values.length,
  trace: Math.floor(index / x.values.length),
})

/** Where in the sweep a point is, such as "RV1 41 %, 75 °C". */
export const describePoint = ({ x, traces }: SweepResult, point: PickedPoint) =>
  [
    `${x.name} ${x.values[point.x]} ${x.unit}`,
    traces &&
      `${traces.name} ${rowOf(traces.values[point.trace], traces.unit)}`,
  ]
    .filter(Boolean)
    .join(", ")
