import { expect, test } from "vitest"

import { fitView, maxZoom, minZoom, startView, zoomAround } from "@/bench/view"

test("zooming keeps what is under the pointer where it is", () => {
  const view = { x: 16, y: 16, scale: 1 }
  const point = { x: 400, y: 300 }
  const zoomed = zoomAround(view, point, 2)
  // The point of the bench under it: (point - offset) / scale, before and after.
  expect((point.x - zoomed.x) / zoomed.scale).toBeCloseTo(point.x - view.x)
  expect((point.y - zoomed.y) / zoomed.scale).toBeCloseTo(point.y - view.y)
})

test("zooming stops at the least and the most", () => {
  expect(zoomAround(startView, { x: 0, y: 0 }, 0.01).scale).toBe(minZoom)
  expect(zoomAround(startView, { x: 0, y: 0 }, 50).scale).toBe(maxZoom)
})

test("fit puts all panels in the middle of what is in view", () => {
  // 10 by 5 cells of 64 pixels is 640 by 320; in 1000 by 600 with 24 pixels around, the width decides.
  const view = fitView(
    { x: 0, y: 0, w: 10, h: 5 },
    { width: 1000, height: 600 }
  )
  expect(view.scale).toBeCloseTo(952 / 640)
  expect(view.x + (640 * view.scale) / 2).toBeCloseTo(500)
  expect(view.y + (320 * view.scale) / 2).toBeCloseTo(300)
  expect(fitView(null, { width: 1000, height: 600 })).toEqual(startView)
})
