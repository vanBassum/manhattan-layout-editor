import { expect, test } from "vitest"

import type { ScreenPoint } from "@/components/cardPlace"
import { fitTo, follow, zoomAt, type Viewport } from "@/viewer/canvas/viewport"

const view: Viewport = { x: 30, y: -20, scale: 10 }

/** What of the drawing is at a point of the screen. */
const under = (v: Viewport, { x, y }: ScreenPoint) => [
  (x - v.x) / v.scale,
  (y - v.y) / v.scale,
]

test("the whole drawing fits, in the middle", () => {
  const fitted = fitTo([-10, 5, 40, 20], { width: 800, height: 600 })

  expect(fitted.scale).toBe(20)
  expect(under(fitted, { x: 400, y: 300 })).toEqual([10, 15])
})

test("zooming keeps what is under the mouse where it is, also at the limits", () => {
  const mouse = { x: 123, y: 45 }
  for (const factor of [1.2, 0.5, 1000, 0.00001]) {
    const [x, y] = under(zoomAt(view, mouse, factor), mouse)
    expect(x).toBeCloseTo(9.3)
    expect(y).toBeCloseTo(6.5)
  }
  expect(zoomAt(view, mouse, 1000).scale).toBe(400)
})

test("two fingers keep hold of what they touch", () => {
  const before = [
    { x: 100, y: 100 },
    { x: 200, y: 100 },
  ]
  const after = [
    { x: 80, y: 140 },
    { x: 280, y: 140 },
  ]

  const moved = follow(view, before, after)

  expect(moved.scale).toBeCloseTo(20)
  for (const k of [0, 1]) {
    const [x, y] = under(moved, after[k])
    expect(x).toBeCloseTo(under(view, before[k])[0])
    expect(y).toBeCloseTo(under(view, before[k])[1])
  }
})
