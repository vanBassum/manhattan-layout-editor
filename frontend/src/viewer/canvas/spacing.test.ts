import { expect, test } from "vitest"

import { gridStep, multiplesInView, rulerStep } from "@/viewer/canvas/spacing"

test("from far away the solid lines of the grid become the fine ones", () => {
  expect(gridStep(20, 5)).toBe(1)
  expect(gridStep(7, 5)).toBe(5)
  expect(gridStep(1, 5)).toBe(25)
})

test("the numbers on a ruler are round and have room", () => {
  expect([100, 40, 12, 3, 1].map(rulerStep)).toEqual([1, 5, 5, 50, 50])
})

test("only the lines in view are drawn", () => {
  // 100 pixels from the drawing's -2.5 to 7.5.
  expect(multiplesInView(25, { x: 0, y: 0, scale: 10 }, 100, 5)).toEqual([0, 1])
})
