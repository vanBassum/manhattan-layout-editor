import { expect, test } from "vitest"

import {
  boundsOf,
  findRoom,
  fit,
  place,
  stretchFree,
  type Placement,
} from "@/bench/layout"

const layout: Placement[] = [
  { id: "a", x: 0, y: 0, w: 10, h: 6 },
  { id: "b", x: 10, y: 0, w: 14, h: 6 },
]

test("a panel stays right of and below the start of the grid, and never gets smaller than the least", () => {
  expect(fit({ x: -2, y: -3, w: 1, h: 1 })).toEqual({ x: 0, y: 0, w: 4, h: 2 })
  // There is no end to the right and down.
  expect(fit({ x: 90, y: 40, w: 30, h: 20 })).toEqual({
    x: 90,
    y: 40,
    w: 30,
    h: 20,
  })
})

test("a panel never covers another one: then it stays where it was", () => {
  expect(place(layout, "a", { x: 5, y: 0, w: 10, h: 6 })).toBe(layout)
  expect(place(layout, "a", { x: 0, y: 6, w: 10, h: 6 })[0]).toEqual({
    id: "a",
    x: 0,
    y: 6,
    w: 10,
    h: 6,
  })
})

test("a panel that is made larger stops against its neighbour", () => {
  expect(stretchFree(layout, "a", layout[0], "e", 6, 0)).toEqual({
    x: 0,
    y: 0,
    w: 10,
    h: 6,
  })
  expect(stretchFree(layout, "a", layout[0], "se", 6, 3)).toEqual({
    x: 0,
    y: 0,
    w: 10,
    h: 9,
  })
})

test("the panels together take the rectangle around them", () => {
  expect(boundsOf(layout)).toEqual({ x: 0, y: 0, w: 24, h: 6 })
  expect(boundsOf([])).toBeNull()
})

test("a new panel stands below the others beside the first, before it goes further right", () => {
  const schematic: Placement[] = [{ id: "s", x: 0, y: 0, w: 14, h: 10 }]
  const size = { w: 5, h: 4 }

  const first = findRoom(schematic, size)
  const second = findRoom([...schematic, { id: "1", ...first }], size)

  expect(first).toEqual({ x: 14, y: 0, ...size })
  expect(second).toEqual({ x: 14, y: 4, ...size })
  // On an empty bench it is at the start.
  expect(findRoom([], size)).toEqual({ x: 0, y: 0, ...size })
})
