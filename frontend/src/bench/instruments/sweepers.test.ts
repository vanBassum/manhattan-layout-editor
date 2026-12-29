import { expect, test } from "vitest"

import type { Supply } from "@/bench/instruments/supplies"
import {
  newSweeper,
  onTarget,
  problemOf,
  targetsOf,
  valuesOf,
  withTargetRenamed,
  type Sweeper,
} from "@/bench/instruments/sweepers"
import { series } from "@/components/series"

const supplies: Supply[] = [
  {
    name: "VCE",
    kind: "voltage",
    value: 1,
    formula: "",
    positive: "C",
    negative: "E",
  },
  {
    name: "IB",
    kind: "current",
    value: 1e-6,
    formula: "",
    positive: "B",
    negative: "E",
  },
]
const targets = targetsOf(supplies, true)
const sweeper: Sweeper = {
  name: "S1",
  target: "IB.Current",
  start: 1e-6,
  end: 1e-3,
  points: 4,
  isLog: true,
  series: null,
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
    expect(problemOf({ ...sweeper, series: id }, targets)).toBeNull()
  }
})

test("a series says why it cannot run", () => {
  const e6 = { ...sweeper, series: "e6" as const }
  expect(problemOf({ ...e6, start: 0 }, targets)).toBe(
    "E6 needs a start and an end above 0."
  )
  expect(problemOf({ ...e6, start: 2.3, end: 3.2 }, targets)).toBe(
    "E6 has nothing between the start and the end."
  )
})

test("of a source, what it keeps can be swept, and the temperature when there is an environment", () => {
  expect(targets.map(({ name, unit }) => [name, unit])).toEqual([
    ["VCE.Voltage", "V"],
    ["IB.Current", "A"],
    ["Environment.Temperature", "°C"],
  ])
  expect(targetsOf(supplies, false)).toHaveLength(2)
})

test("every target can be swept at once, and keeps the range in the same unit", () => {
  for (const { name } of targets) {
    expect(
      problemOf(onTarget(newSweeper([]), name, targets), targets)
    ).toBeNull()
  }
  const other = { ...supplies[1], name: "IC" }
  const all = targetsOf([...supplies, other], false)
  expect(onTarget(sweeper, "IC.Current", all)).toEqual({
    ...sweeper,
    target: "IC.Current",
  })
})

test("it says why it cannot run", () => {
  expect(problemOf(sweeper, targets)).toBeNull()
  expect(problemOf({ ...sweeper, target: "" }, targets)).toBe(
    "Choose a target."
  )
  // The source keeps a current now, or is gone.
  expect(problemOf({ ...sweeper, target: "IB.Voltage" }, targets)).toBe(
    "There is no IB.Voltage to set."
  )
  expect(problemOf({ ...sweeper, start: 0 }, targets)).toBe(
    "Log needs a start and an end above 0."
  )
})

test("it goes on changing a source that is renamed, and only that one", () => {
  expect(withTargetRenamed(sweeper, "IB", "Base").target).toBe("Base.Current")
  expect(withTargetRenamed(sweeper, "I", "Base")).toBe(sweeper)
})
