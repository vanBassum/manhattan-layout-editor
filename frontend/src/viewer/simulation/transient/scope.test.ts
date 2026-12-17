import { expect, test } from "vitest"

import type { ChartCurve, ChartScale } from "@/chart/types"
import {
  crossingNear,
  fitted,
  onRaster,
  sightOf,
  stepAfter,
  stepBefore,
} from "@/viewer/simulation/transient/scope"

const us = 1e-6
const rounded = (values: number[]) =>
  values.map((value) => Number(value.toPrecision(6)))

test("the trigger is the crossing that is the closest, in its own direction and between two steps", () => {
  const seconds = [0, 1, 2, 3, 4, 5, 6]
  const values = [0, 4, 0, 4, 0, 4, null]

  expect(crossingNear(seconds, values, 1, true, 3)).toEqual({
    at: 2.25,
    within: 1,
  })
  expect(crossingNear(seconds, values, 1, false, 3)?.at).toBe(3.75)
  expect(crossingNear(seconds, values, 5, true, 3)).toBeNull()
})

test("it starts with the trigger in the middle and the measurement on all of the screen", () => {
  const free = { perDivision: null, position: null }

  expect(sightOf(free, 10 * us, [0, 30 * us])).toMatchObject({
    perDivision: 2 * us,
    position: 0,
  })
  // One edge near the start: there is nothing to see before 0.
  expect(rounded(sightOf(free, 1 * us, [0, 50 * us]).range)).toEqual([
    0, 0.00005,
  ])
})

test("a place that has nothing of this measurement is not kept", () => {
  const far = { perDivision: 1 * us, position: 900 * us }

  expect(sightOf(far, 0, [0, 1000 * us]).position).toBe(900 * us)
  expect(sightOf(far, 10 * us, [0, 30 * us]).position).toBe(0)
})

test("fitting shows everything on most of the screen", () => {
  for (const stop of [30, 65, 10, 14, 99].map((time) => time * us)) {
    const { range } = sightOf(fitted(3.3 * us, [0, stop]), 3.3 * us, [0, stop])
    const length = range[1] - range[0]
    expect(range[0]).toBeLessThan(length * 0.005)
    expect(range[1]).toBeGreaterThan(stop - length * 0.005)
    expect(stop / length).toBeGreaterThan(0.5)
  }
})

test("the time per division goes through 1, 2 and 5", () => {
  expect([1, 2, 5, 3, 8].map(stepAfter)).toEqual([2, 5, 10, 5, 10])
  expect([1, 2, 5, 3, 8].map(stepBefore)).toEqual([0.5, 1, 2, 2, 5])
})

const scale = (more: Partial<ChartScale> = {}): ChartScale => ({
  id: "v",
  label: "Voltage",
  unit: "V",
  ...more,
})
const curve = (values: number[]) =>
  ({ scale: "v", values }) as unknown as ChartCurve

test("every scale has 8 divisions around its 0, or around its offset", () => {
  expect(onRaster([scale()], [curve([-5, 5]), curve([7])])[0]).toMatchObject({
    step: 2,
    range: [-8, 8],
  })
  expect(onRaster([scale({ range: [1, 5], step: 0.5 })], [])[0].range).toEqual([
    -1, 3,
  ])
})

test("a ripple on a voltage that is always there is seen without setting anything", () => {
  const [{ step, range }] = onRaster([scale()], [curve([11.95, 12.05])])

  expect(step).toBe(0.02)
  expect(rounded(range)).toEqual([11.92, 12.08])
})
