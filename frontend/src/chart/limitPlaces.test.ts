import { expect, test } from "vitest"

import { placesOfLimits } from "@/chart/limitPlaces"
import type { ChartLimit } from "@/chart/types"

const x = {
  label: "VCC",
  unit: "V",
  values: Array.from({ length: 11 }, (_, k) => k),
}

const limit = (
  name: string,
  from: number,
  to: number,
  row: string | null = null
): ChartLimit => ({
  name,
  unit: "W",
  row,
  from,
  to,
  uses: Array.from({ length: to - from + 1 }, () => ({
    actual: 2,
    allowed: 1,
  })),
  about: "",
})

/** Every volt is 100 pixels. */
const placesOf = (limits: ChartLimit[], from = 0) =>
  placesOfLimits(limits, x, (value) => 100 * (value - from), 1000)

test("the area is where anything gets too much, and every limit says where that starts", () => {
  const { areas, flags } = placesOf([limit("R3", 2, 10), limit("Q1", 5, 10)])

  expect(areas).toEqual([{ left: 200, width: 800 }])
  expect(flags.map(({ text, left, x }) => [text, left, x])).toEqual([
    ["R3 · 1 W", 200, "2 V"],
    ["Q1 · 1 W", 500, "5 V"],
  ])
})

test("a limit that several traces exceed has one flag, where the first does", () => {
  const { areas, flags } = placesOf([
    limit("Q5", 6, 10, "25 °C"),
    limit("Q5", 4, 10, "75 °C"),
  ])

  expect(areas).toHaveLength(1)
  expect(flags.map(({ left }) => left)).toEqual([400])
})

test("what is too much from the start says where it ends", () => {
  expect(
    placesOf([limit("R1", 0, 3), limit("R1", 8, 10)]).flags.map(
      ({ left }) => left
    )
  ).toEqual([300, 800])
})

test("flags never cover each other, and without room for one its line stays", () => {
  const { flags } = placesOf(
    Array.from({ length: 6 }, (_, k) => limit(`R${k}`, 5, 10))
  )

  expect(flags.map(({ flag }) => flag?.lane ?? null)).toEqual([
    0,
    1,
    2,
    3,
    null,
    null,
  ])
  expect(flags.filter(({ x }) => x !== null)).toHaveLength(1)
})

test("what starts out of sight has no flag, and its area fills what is in sight", () => {
  const { areas, flags } = placesOf([limit("R3", 2, 10)], 5)

  expect(areas).toEqual([{ left: 0, width: 500 }])
  expect(flags).toEqual([])
})
