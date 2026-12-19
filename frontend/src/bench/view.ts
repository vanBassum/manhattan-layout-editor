import type { Size } from "@/components/useElementSize"
import { cell, type Rect } from "@/bench/layout"
import type { Viewport } from "@/viewer/canvas/viewport"

/** How far the bench zooms out and in. */
export const minZoom = 0.25
export const maxZoom = 2

/** One step of the buttons. */
export const zoomStep = 1.25

/** The bench at 100%, with a little room before its first cell. */
export const startView: Viewport = { x: 16, y: 16, scale: 1 }

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** Larger or smaller, with what is at the point (in pixels from the top left of the bench) staying there. */
export function zoomAround(
  view: Viewport,
  point: { x: number; y: number },
  scale: number
): Viewport {
  const next = clamp(scale, minZoom, maxZoom)
  const grown = next / view.scale
  return {
    x: point.x - (point.x - view.x) * grown,
    y: point.y - (point.y - view.y) * grown,
    scale: next,
  }
}

/** All these cells in view, in the middle, with some room around them. */
export function fitView(bounds: Rect | null, size: Size): Viewport {
  if (!bounds) return startView
  const room = 24
  const width = bounds.w * cell
  const height = bounds.h * cell
  const scale = clamp(
    Math.min(
      (size.width - 2 * room) / width,
      (size.height - 2 * room) / height
    ),
    minZoom,
    maxZoom
  )
  return {
    x: size.width / 2 - (bounds.x * cell + width / 2) * scale,
    y: size.height / 2 - (bounds.y * cell + height / 2) * scale,
    scale,
  }
}
