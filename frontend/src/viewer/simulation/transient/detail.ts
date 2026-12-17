import type { Range } from "@/chart/range"
import type {
  TransientResult,
  TransientTrace,
} from "@/viewer/simulation/transient/transient"

/** A stretch of time, in s. */
export interface Span {
  from: number
  to: number
}

/** A part of a result, with more of its steps. */
export interface Detail extends Span {
  result: TransientResult
}

/** More points than this across a graph cannot be told apart. */
const enough = 2000

const countIn = ({ seconds }: TransientTrace, { from, to }: Span) =>
  seconds.filter((at) => at >= from && at <= to).length

/**
 * What to measure again to see every step of what is in sight. Null when there is enough of it already: when nothing was
 * left out, when there are more points than can be seen, or when it would give hardly more than there is.
 * @param detail What was measured again before.
 */
export function spanFor(
  result: TransientResult,
  detail: Detail | null,
  [from, to]: Range,
  isShown: (trace: number) => boolean
): Span | null {
  const { start, stop } = result.time
  const sight = { from: Math.max(from, start), to: Math.min(to, stop) }
  const length = sight.to - sight.from
  const source: Detail =
    detail && detail.from <= sight.from && detail.to >= sight.to
      ? detail
      : { from: start, to: stop, result }
  if (length <= 0 || length >= (source.to - source.from) / 2) {
    return null
  }
  const isCoarse = source.result.curves.some(
    (trace, k) =>
      isShown(k) && trace.isSummary && countIn(trace, sight) < enough
  )
  return isCoarse
    ? {
        // Some more at both sides, to move around without measuring again.
        from: Math.max(start, sight.from - length / 2),
        to: Math.min(stop, sight.to + length / 2),
      }
    : null
}

/** The result with the steps of a detail in the place of its own. What is known of all of it stays. */
export const withDetail = (
  result: TransientResult,
  detail: Detail | null
): TransientResult =>
  detail
    ? {
        ...result,
        curves: result.curves.map((trace, k) =>
          merged(trace, detail.result.curves[k])
        ),
      }
    : result

function merged(all: TransientTrace, part: TransientTrace): TransientTrace {
  if (!all.isSummary || part.seconds.length === 0) {
    return all
  }
  const first = all.seconds.findIndex((at) => at >= part.seconds[0])
  const last = part.seconds[part.seconds.length - 1]
  const next = all.seconds.findIndex((at) => at > last)
  const joined = <T>(own: T[], more: T[]): T[] =>
    own.slice(0, first).concat(more, next < 0 ? [] : own.slice(next))
  return {
    ...all,
    seconds: joined(all.seconds, part.seconds),
    curves: all.curves.map((curve, k) => ({
      ...curve,
      values: joined(curve.values, part.curves[k].values),
    })),
  }
}
