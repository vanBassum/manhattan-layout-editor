import { expect, test } from "vitest"

import {
  fitView,
  levelFrom,
  startView,
  zoomAround,
  zoomLevels,
} from "@/bench/view"

test("zooming keeps what is under the pointer where it is", () => {
  const view = { x: 16, y: 16, scale: 1 }
  const point = { x: 400, y: 300 }
  const zoomed = zoomAround(view, point, 2)
  // The point of the bench under it: (point - offset) / scale, before and after.
  expect((point.x - zoomed.x) / zoomed.scale).toBeCloseTo(point.x - view.x)
  expect((point.y - zoomed.y) / zoomed.scale).toBeCloseTo(point.y - view.y)
})

test("the bench zooms in fixed steps, and stops at the least and the most", () => {
  expect(levelFrom(1, 1)).toBe(1.25)
  expect(levelFrom(1, -1)).toBe(0.75)
  // A scale from before the steps goes to the step beside the nearest one.
  expect(levelFrom(1.1, 1)).toBe(1.25)
  expect(levelFrom(zoomLevels[0], -1)).toBe(zoomLevels[0])
  expect(levelFrom(zoomLevels.at(-1)!, 1)).toBe(zoomLevels.at(-1))
})

test("fit puts all panels in the middle of what is in view, at a step", () => {
  // 10 by 5 cells of 64 pixels is 640 by 320; in 1000 by 600 with 24 pixels around, 1.49 fits: 1.25 is the step.
  const view = fitView(
    { x: 0, y: 0, w: 10, h: 5 },
    { width: 1000, height: 600 }
  )
  expect(view.scale).toBe(1.25)
  expect(view.x + (640 * view.scale) / 2).toBeCloseTo(500)
  expect(view.y + (320 * view.scale) / 2).toBeCloseTo(300)
  expect(fitView(null, { width: 1000, height: 600 })).toEqual(startView)
})
