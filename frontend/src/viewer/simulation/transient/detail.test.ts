import { expect, test } from "vitest"

import {
  spanFor,
  withDetail,
  type Detail,
} from "@/viewer/simulation/transient/detail"
import type {
  TransientResult,
  TransientTrace,
} from "@/viewer/simulation/transient/transient"

const traceOf = (
  seconds: number[],
  isSummary: boolean,
  valueAt = (at: number) => at
): TransientTrace => ({
  steps: 1e6,
  isSummary,
  seconds,
  curves: [
    {
      values: seconds.map(valueAt),
      min: { value: 0, seconds: 0 },
      max: { value: 1, seconds: 1 },
      accuracy: null,
      measurements: null,
      warnings: [],
    },
  ],
  notVerified: null,
})

const resultOf = (...curves: TransientTrace[]) =>
  ({ time: { start: 0, stop: 1, maxStep: 1e-6 }, curves }) as TransientResult

const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, k) => from + ((to - from) * k) / count)

const all = () => true

test("nothing is measured again when all steps are there, or when there are enough", () => {
  const every = resultOf(traceOf(steps(0, 1, 50), false))
  expect(spanFor(every, null, [0.4, 0.41], all)).toBeNull()

  const fine = resultOf(traceOf(steps(0, 1, 20_000), true))
  expect(spanFor(fine, null, [0.4, 0.51], all)).toBeNull()
  expect(spanFor(fine, null, [0.4, 0.45], all)).toEqual({
    from: expect.closeTo(0.375),
    to: expect.closeTo(0.475),
  })
})

test("all of it, or more than that, is what there is already", () => {
  const coarse = resultOf(traceOf(steps(0, 1, 100), true))
  expect(spanFor(coarse, null, [0, 1], all)).toBeNull()
  expect(spanFor(coarse, null, [-5, 5], all)).toBeNull()
  expect(spanFor(coarse, null, [2, 3], all)).toBeNull()
})

test("a trace that is hidden is no reason to measure again", () => {
  const result = resultOf(
    traceOf(steps(0, 1, 50), false),
    traceOf(steps(0, 1, 50), true)
  )
  expect(spanFor(result, null, [0, 0.1], (k) => k === 0)).toBeNull()
  expect(spanFor(result, null, [0, 0.1], all)).not.toBeNull()
})

test("within a part that has every step one can go on", () => {
  const result = resultOf(traceOf(steps(0, 1, 100), true))
  const detail: Detail = {
    from: 0.2,
    to: 0.4,
    result: resultOf(traceOf(steps(0.2, 0.4, 30), false)),
  }
  expect(spanFor(result, detail, [0.25, 0.26], all)).toBeNull()
  expect(spanFor(result, detail, [0.39, 0.41], all)).not.toBeNull()
})

test("a detail takes the place of the same part, and the extremes stay", () => {
  const result = resultOf(traceOf([0, 0.2, 0.5, 0.8, 1], true))
  const detail: Detail = {
    from: 0.4,
    to: 0.6,
    result: resultOf(traceOf([0.35, 0.45, 0.5, 0.55, 0.65], false)),
  }
  const [trace] = withDetail(result, detail).curves
  expect(trace.seconds).toEqual([0, 0.2, 0.35, 0.45, 0.5, 0.55, 0.65, 0.8, 1])
  expect(trace.curves[0].values).toEqual(trace.seconds)
  expect(trace.curves[0].max).toEqual({ value: 1, seconds: 1 })
})
