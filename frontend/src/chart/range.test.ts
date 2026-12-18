import { expect, test } from "vitest"

import { minorTicksOf, stepOf, ticksOf } from "@/chart/layout"
import {
  isUsable,
  nearestIndex,
  positionOf,
  rangeOf,
  shifted,
  valueAt,
  zoomed,
} from "@/chart/range"

test("a value is where its position says, also when every factor of ten is as long as the next", () => {
  expect(positionOf(25, [0, 100], false)).toBe(0.25)
  expect(positionOf(10, [1, 1000], true)).toBeCloseTo(1 / 3)
  expect(valueAt(2 / 3, [1, 1000], true)).toBeCloseTo(100)
})

test("zooming leaves what is under the mouse where it is", () => {
  const linear = zoomed([0, 100], 0.25, 0.5, false)
  expect(linear).toEqual([12.5, 62.5])
  expect(positionOf(25, linear, false)).toBe(0.25)

  const decades = zoomed([1, 1000], 1 / 3, 2, true)
  expect(positionOf(10, decades, true)).toBeCloseTo(1 / 3)
})

test("moving keeps the length", () => {
  expect(shifted([10, 20], 0.5, false)).toEqual([15, 25])
  const [from, to] = shifted([1, 100], 0.5, true)
  expect([from, to / from]).toEqual([expect.closeTo(10), expect.closeTo(100)])
})

test("a range that is too small to tell two values apart is of no use", () => {
  expect(isUsable([1, 1 + 1e-12], false)).toBe(false)
  expect(isUsable([0, 10], true)).toBe(false)
  expect(isUsable([0, 10], false)).toBe(true)
})

test("everything fits, with 0 in sight when it starts near it", () => {
  expect(rangeOf([0.001, 0.06], false)).toEqual([0, expect.closeTo(0.06295)])
  expect(rangeOf([-12, -11.9], false)[1]).toBeLessThan(-11.8)
  expect(rangeOf([0, -5, 1e-6, 1], true)).toEqual([1e-6 / 1.5, 1.5])
  expect(rangeOf([], false)).toEqual([0, 1])
})

test("the nearest value is found, at the ends too", () => {
  const values = [0, 1, 2, 10]
  expect(
    [-5, 0.4, 0.6, 5.9, 6.1, 99].map((v) => nearestIndex(values, v, false))
  ).toEqual([0, 0, 1, 2, 3, 3])
  expect(nearestIndex([1, 10, 100], 40, true)).toBe(2)
})

test("lines come at round values", () => {
  expect(stepOf(0.0033)).toBe(0.005)
  expect(ticksOf([0, 0.062], false, 8)).toEqual([
    0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06,
  ])
  expect(ticksOf([1e-6, 1], true, 8)).toEqual([
    1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1,
  ])
  expect(ticksOf([-0.1, 0.1], false, 8, 0.05)).toEqual([
    -0.1, -0.05, 0, 0.05, 0.1,
  ])
})

test("a step that somebody chose gives way when it is too large or too small for what is in sight", () => {
  expect(ticksOf([0.011, 0.0149], false, 8, 0.005)).toEqual([
    0.011, 0.0115, 0.012, 0.0125, 0.013, 0.0135, 0.014, 0.0145,
  ])
  const lines = ticksOf([-1, 1], false, 8, 0.005)
  expect(lines.length).toBeLessThan(12)
  expect(lines.at(-1)).toBe(1)
})

test("degrees have lines at parts of a circle, and the decades of a frequency have lines between them", () => {
  const degrees = [1, 5, 15, 30, 45, 90, 180]
  expect(ticksOf([-190, 10], false, 8, degrees)).toEqual([
    -180, -150, -120, -90, -60, -30, 0,
  ])
  expect(ticksOf([-370, 10], false, 8, degrees)).toEqual([
    -360, -270, -180, -90, 0,
  ])
  expect(minorTicksOf([10, 1000], true)).toHaveLength(16)
  expect(minorTicksOf([10, 1000], false)).toEqual([])
})

test("a flat curve does not fill the height with its rounding", () => {
  const [low, high] = rangeOf([-12.0412, -12.04119], false, 1)
  expect(high - low).toBeGreaterThan(1)
  expect((high + low) / 2).toBeCloseTo(-12.0412, 3)
})

test("the nearest of values that go back and forth, without those that are not a number", () => {
  const values = [NaN, 1, 5, 3, NaN, 2]
  expect([0, 2.2, 3.4, 9].map((v) => nearestIndex(values, v, false))).toEqual([
    1, 5, 3, 2,
  ])
  expect(nearestIndex([NaN, 100, 10], 30, true)).toBe(2)
})
