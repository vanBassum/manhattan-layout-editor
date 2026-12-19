import { expect, test } from "vitest"

import { fit, place, stretchFree, type Placement } from "@/bench/layout"

const layout: Placement[] = [
  { id: "a", x: 0, y: 0, w: 10, h: 6 },
  { id: "b", x: 10, y: 0, w: 14, h: 6 },
]

test("a panel stays on the grid and never gets smaller than the least", () => {
  expect(fit({ x: 20, y: -3, w: 10, h: 1 })).toEqual({
    x: 14,
    y: 0,
    w: 10,
    h: 2,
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
