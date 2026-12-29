import { expect, test } from "vitest"

import {
  newSweeper,
  ofQuantity,
  problemOf,
  sweepQuantities,
  valuesOf,
  type Sweeper,
} from "@/bench/instruments/sweepers"
import { series } from "@/components/series"

const sweeper: Sweeper = {
  name: "S1",
  quantity: "current",
  start: 1e-6,
  end: 1e-3,
  points: 4,
  isLog: true,
  series: null,
  startFormula: "",
  endFormula: "",
  pointsFormula: "",
}

test("the values go from the start to the end, by the same amount or the same factor", () => {
  expect(valuesOf(sweeper)).toEqual([1e-6, 1e-5, 1e-4, 1e-3])
  expect(
    valuesOf({ ...sweeper, start: 5, end: -1, points: 4, isLog: false })
  ).toEqual([5, 3, 1, -1])
})

test("a series gives its own values between the start and the end, up and down", () => {
  const along = (series: Sweeper["series"], start: number, end: number) =>
    valuesOf({ ...sweeper, series, start, end })

  expect(along("oneTwoFive", 1e-6, 1e-5)).toEqual([1e-6, 2e-6, 5e-6, 1e-5])
  // Of 3 and 30, neither is in it.
  expect(along("oneTwoFive", 3, 30)).toEqual([5, 10, 20])
  expect(along("e6", 10, 1)).toEqual([10, 6.8, 4.7, 3.3, 2.2, 1.5, 1])
  for (const { id, stops } of series) {
    expect(along(id, 1, 10)).toEqual([...stops, 10])
    expect(problemOf({ ...sweeper, series: id })).toBeNull()
  }
})

test("a series says why it cannot run", () => {
  const e6 = { ...sweeper, series: "e6" as const }
  expect(problemOf({ ...e6, start: 0 })).toBe(
    "E6 needs a start and an end above 0."
  )
  expect(problemOf({ ...e6, start: 2.3, end: 3.2 })).toBe(
    "E6 has nothing between the start and the end."
  )
})

test("every quantity has a range of its own that can run at once", () => {
  expect(problemOf(newSweeper([]))).toBeNull()
  for (const { id, range } of sweepQuantities) {
    const changed = ofQuantity(
      { ...newSweeper([]), startFormula: "V1.Voltage" },
      id
    )
    expect(changed).toMatchObject({ quantity: id, ...range, startFormula: "" })
    expect(problemOf(changed)).toBeNull()
  }
})

test("it says why it cannot run", () => {
  expect(problemOf(sweeper)).toBeNull()
  expect(problemOf({ ...sweeper, start: 0 })).toBe(
    "Log needs a start and an end above 0."
  )
})
