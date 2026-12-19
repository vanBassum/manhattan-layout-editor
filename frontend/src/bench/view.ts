import type { Size } from "@/components/useElementSize"
import { cell, type Rect } from "@/bench/layout"
import type { Viewport } from "@/viewer/canvas/viewport"

/**
 * How large the cells can be, as a part of 64 pixels: the bench zooms in these steps only. What is on a panel keeps
 * its size on the screen, so below half of it a panel has hardly room for anything.
 */
export const zoomLevels = [0.5, 0.75, 1, 1.25, 1.5, 2] as const

/** The bench at 100%, with a little room before its first cell. */
export const startView: Viewport = { x: 16, y: 16, scale: 1 }

/** The level that is the given number of steps from this scale: 1 is one larger, −1 one smaller. */
export function levelFrom(scale: number, steps: number): number {
  const nearest = zoomLevels.reduce(
    (best, level, k) =>
      Math.abs(level - scale) < Math.abs(zoomLevels[best] - scale) ? k : best,
    0
  )
  const k = Math.min(zoomLevels.length - 1, Math.max(0, nearest + steps))
  return zoomLevels[k]
}

/** At another level, with what is at the point (in pixels from the top left of the bench) staying there. */
export function zoomAround(
  view: Viewport,
  point: { x: number; y: number },
  scale: number
): Viewport {
  const grown = scale / view.scale
  return {
    x: point.x - (point.x - view.x) * grown,
    y: point.y - (point.y - view.y) * grown,
    scale,
  }
}

/** All these cells in view, in the middle, at the largest level at which they fit; or else the smallest. */
export function fitView(bounds: Rect | null, size: Size): Viewport {
  if (!bounds) return startView
  const room = 24
  const width = bounds.w * cell
  const height = bounds.h * cell
  const fits = Math.min(
    (size.width - 2 * room) / width,
    (size.height - 2 * room) / height
  )
  const scale =
    [...zoomLevels].reverse().find((level) => level <= fits) ?? zoomLevels[0]
  return {
    x: size.width / 2 - (bounds.x * cell + width / 2) * scale,
    y: size.height / 2 - (bounds.y * cell + height / 2) * scale,
    scale,
  }
}
