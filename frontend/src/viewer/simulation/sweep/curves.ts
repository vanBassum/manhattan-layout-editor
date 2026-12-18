import type {
  ChartCurve,
  ChartData,
  ChartLimit,
  ChartMark,
} from "@/chart/types"
import { preciseQuantity } from "@/components/quantity"
import { nameOfLimit, tooMuch } from "@/viewer/simulation/limits/limits"
import {
  chartOfChannels,
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"
import {
  titleOf,
  type SweepChannel,
  type SweepResult,
} from "@/viewer/simulation/sweep/sweep"

interface Options {
  result: SweepResult
  channels: SweepChannel[]
  /** The reading along x. Null: the parameter of the sweep. */
  along: SweepChannel | null
  shown: ShownChannel[]
  hiddenTraces: ReadonlySet<number>
  isDark: boolean
}

/**
 * What a chart shows of a result: a curve for every channel and every trace that is in sight. Along a reading, each
 * trace has the values of its own points, in the order of the sweep: a curve can go back. A point without a value of x
 * is a gap.
 */
export function chartOf({
  result,
  channels,
  along,
  shown,
  hiddenTraces,
  isDark,
}: Options): ChartData {
  const length = result.x.values.length
  const columnOf = ({ reading, isAbsolute }: SweepChannel) => {
    const column = result.columns.find(({ name }) => name === reading)
    return (
      column && {
        unit: column.unit,
        valuesOf: (trace: number) => {
          const own = column.values.slice(trace * length, (trace + 1) * length)
          return isAbsolute ? own.map((value) => value && Math.abs(value)) : own
        },
      }
    )
  }
  // A result from before there was such a reading has it along its parameter.
  const x = along && columnOf(along)
  const xOf =
    x && ((trace: number) => x.valuesOf(trace).map((value) => value ?? NaN))
  const measured = channels.map((channel, k) => ({
    ...shown[k],
    valuesOf: (trace: number) => columnOf(channel)?.valuesOf(trace) ?? null,
    xOf: xOf ?? undefined,
  }))
  return {
    x:
      x && along
        ? {
            label: titleOf(along),
            unit: x.unit,
            values: [
              ...new Set(
                Array.from(
                  { length: result.traces?.values.length ?? 1 },
                  (_, k) => xOf!(k)
                ).flat()
              ),
            ]
              .filter(Number.isFinite)
              .sort((a, b) => a - b),
          }
        : {
            label: result.x.name,
            unit: result.x.unit,
            values: result.x.values,
          },
    ...chartOfChannels(measured, result.traces, hiddenTraces, isDark),
    // The values of x of a point without an answer are not known, so it has no place to say so.
    marks: xOf ? [] : marksOf(result),
    limits: limitsOf(result, hiddenTraces, xOf ?? null),
  }
}

/** The traces of which no point has an answer, by their value, with the first reason. */
export function tracesWithoutPoints({
  failed,
  x,
  traces,
}: SweepResult): ReadonlyMap<number, string> {
  const points = new Map<number, { count: number; reason: string }>()
  for (const { point, reason } of failed) {
    const trace = Math.floor(point / x.values.length)
    const was = points.get(trace)
    points.set(trace, {
      count: (was?.count ?? 0) + 1,
      reason: was?.reason ?? reason,
    })
  }
  return new Map(
    [...points]
      .filter(([, { count }]) => count === x.values.length)
      .map(([trace, { reason }]) => [traces!.values[trace], reason])
  )
}

/** The values of x without an answer, with the reasons. */
function marksOf({ failed, x, traces }: SweepResult): ChartMark[] {
  const reasons = new Map<number, string[]>()
  for (const { point, reason } of failed) {
    const index = point % x.values.length
    const trace = traces?.values[Math.floor(point / x.values.length)]
    const text =
      trace === undefined ? reason : `${rowOf(trace, traces!.unit)}: ${reason}`
    reasons.set(index, [...(reasons.get(index) ?? []), text])
  }
  const most = 3
  return [...reasons].map(([index, texts]) => ({
    index,
    text: texts.slice(0, most).join(" "),
  }))
}

/** Where parts get more than they can take, also those that no channel shows. Not of a trace that is hidden. */
const limitsOf = (
  { limits, x, traces }: SweepResult,
  hiddenTraces: ReadonlySet<number>,
  xOf: ((trace: number) => number[]) | null
): ChartLimit[] =>
  limits.exceeded.flatMap((limit) =>
    limit.ranges.flatMap((range) => {
      const length = x.values.length
      const trace = traces?.values[Math.floor(range.from / length)]
      return trace !== undefined && hiddenTraces.has(trace)
        ? []
        : [
            {
              name: nameOfLimit(limit),
              unit: limit.unit,
              row: trace === undefined ? null : rowOf(trace, traces!.unit),
              from: range.from % length,
              to: range.to % length,
              ...(xOf && { x: xOf(Math.floor(range.from / length)) }),
              uses: range.points ?? [],
              about: `${limit.part}: ${tooMuch(limit, range, range.from === range.to ? "" : "up to ")}`,
            },
          ]
    })
  )

/** The place of a curve's trace among the values of the second parameter. 0 when there is no such parameter. */
export const traceOf = (
  { traces }: Pick<SweepResult, "traces">,
  { row }: ChartCurve
) =>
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
    `${x.name} ${preciseQuantity(x.values[point.x], x.unit)}`,
    traces &&
      `${traces.name} ${rowOf(traces.values[point.trace], traces.unit)}`,
  ]
    .filter(Boolean)
    .join(", ")
