import { allX } from "@/chart/ownX"
import type { ChartData, ChartLimit } from "@/chart/types"
import { preciseQuantity, quantity } from "@/components/quantity"
import {
  chartOfChannels,
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { nameOfLimit, tooMuchOverTime } from "@/viewer/simulation/limits/limits"
import { gathered, type Note } from "@/viewer/simulation/notes"
import type { SweepChannel } from "@/viewer/simulation/sweep/sweep"
import {
  curveOf,
  type TransientResult,
} from "@/viewer/simulation/transient/transient"

interface Options {
  result: TransientResult
  channels: SweepChannel[]
  shown: ShownChannel[]
  hiddenTraces: ReadonlySet<number>
  isDark: boolean
  /** Those of the whole measurement: a part of it does not know them. */
  limits?: TransientResult["limits"]
}

/** What a chart shows of a result: every channel and every trace that is in sight, each at the steps of its own trace. */
export function chartOf({
  result,
  channels,
  shown,
  hiddenTraces,
  isDark,
  limits = result.limits,
}: Options): ChartData {
  const { curves, scales } = chartOfChannels(
    channels.map(({ reading, isAbsolute }, k) => ({
      ...shown[k],
      xOf: (trace: number) => result.curves[trace].seconds,
      valuesOf: (trace: number) => {
        const own = curveOf(result, reading, trace)?.values
        return own
          ? isAbsolute
            ? own.map((value) => value && Math.abs(value))
            : own
          : null
      },
    })),
    result.traces,
    hiddenTraces,
    isDark
  )
  const { start, stop } = result.time
  return {
    x: {
      label: "Time",
      unit: "s",
      values: allX(
        curves.length > 0
          ? curves.flatMap(({ x }) => (x ? [x] : []))
          : [[start, stop]]
      ),
    },
    curves,
    scales,
    marks: [],
    limits: limits ? limitsOf(limits, result, hiddenTraces) : [],
  }
}

/** When parts get more than they can take, also those that no channel shows. Not in a trace that is hidden. */
const limitsOf = (
  { exceeded }: NonNullable<TransientResult["limits"]>,
  { traces }: TransientResult,
  hiddenTraces: ReadonlySet<number>
): ChartLimit[] =>
  exceeded.flatMap((check) => {
    const trace = traces?.values[check.trace]
    return trace !== undefined && hiddenTraces.has(trace)
      ? []
      : check.stretches.map(({ points }): ChartLimit => ({
          name: nameOfLimit(check),
          unit: check.unit,
          row: trace === undefined ? null : rowOf(trace, traces!.unit),
          from: 0,
          to: points!.seconds.length - 1,
          x: points!.seconds,
          uses: points!.actual.map((actual) => ({
            actual,
            allowed: check.allowed,
          })),
          about: `${check.part}: ${tooMuchOverTime(check, "up to ")}`,
        }))
  })

const countOf = ({ traces }: TransientResult) => traces?.values.length ?? 1

/** The largest value of each channel, without its sign. Null when it was not measured. */
export const sizesOf = (
  result: TransientResult | null,
  channels: SweepChannel[]
): (number | null)[] =>
  channels.map(({ reading }) => {
    let most = 0
    for (let k = 0; result && k < countOf(result); k++) {
      const curve = curveOf(result, reading, k)
      most = Math.max(
        most,
        Math.abs(curve?.min?.value ?? 0),
        Math.abs(curve?.max?.value ?? 0)
      )
    }
    return most || null
  })

/** A moment of a trace, such as "5.15 µs, C1 2.2 µF". */
export const describeMoment = (
  { traces }: TransientResult,
  seconds: number,
  trace: number
) =>
  [
    preciseQuantity(seconds, "s"),
    traces && `${traces.name} ${rowOf(traces.values[trace], traces.unit)}`,
  ]
    .filter(Boolean)
    .join(", ")

/** About how large the error of a reading is, in the trace where that counts the most. */
export interface ReadingError {
  reading: string
  unit: string
  within: number
  /** Of how far the curve goes. */
  part: number
}

/** The error of every reading that was checked, the worst first. */
export const errorsOf = ({
  readings,
  curves,
}: TransientResult): ReadingError[] =>
  readings
    .flatMap(({ reading, unit }, k): ReadingError[] => {
      const errors = curves.flatMap((trace) => {
        const { accuracy, min, max } = trace.curves[k] ?? {}
        return accuracy && min && max
          ? [
              {
                within: accuracy.within,
                part:
                  accuracy.within / Math.max(max.value - min.value, 1e-12) || 0,
              },
            ]
          : []
      })
      const worst = errors.sort((a, b) => b.part - a.part)[0]
      return worst ? [{ reading, unit, ...worst }] : []
    })
    .sort((a, b) => b.part - a.part)

/** Such as "VOUT ±15 mV". */
export const describeError = ({ reading, unit, within }: ReadingError) =>
  `${reading} ±${quantity(within, unit)}`

/** Why a trace is missing, and what can be wrong with those that are there. */
export function notesOf(result: TransientResult): Note[] {
  const { failed, curves, readings, traces, transient } = result
  const notes = gathered(
    [
      ...failed.map(({ trace, reason }) => ({
        trace,
        text: reason,
        isFailure: true,
      })),
      ...curves.flatMap(({ notVerified }, trace) =>
        notVerified
          ? [
              {
                trace,
                text: `Not verified, so nothing is known of the error. ${notVerified}`,
                isFailure: false,
              },
            ]
          : []
      ),
      ...curves.flatMap((each, trace) =>
        each.curves.flatMap(({ warnings }, k) =>
          warnings.map((text) => ({
            trace,
            text: `${readings[k].reading}: ${text}`,
            isFailure: false,
          }))
        )
      ),
    ],
    traces
  )
  return transient.isVerified === false
    ? [
        ...notes,
        {
          text: "The accuracy check is off, so nothing is known of the error.",
          traces: null,
          isFailure: false,
          alike: [],
        },
      ]
    : notes
}
