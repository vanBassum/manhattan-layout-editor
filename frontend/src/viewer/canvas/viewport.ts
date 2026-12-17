import type { Size } from "@/components/useElementSize"

/** Where a drawing is on the screen: a point p of it is at p × scale + (x, y), in pixels. */
export interface Viewport {
  x: number
  y: number
  scale: number
}

export interface ScreenPoint {
  x: number
  y: number
}

export interface ScreenBox {
  left: number
  top: number
  right: number
  bottom: number
}

/** Where an area [x, y, width, height] of the drawing is. */
export const onScreen = (
  { x, y, scale }: Viewport,
  [left, top, width, height]: number[]
): ScreenBox => ({
  left: x + left * scale,
  top: y + top * scale,
  right: x + (left + width) * scale,
  bottom: y + (top + height) * scale,
})

const minScale = 1
const maxScale = 400

/** A small drawing does not have to fill the screen. */
const maxFitScale = 60

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** All of the bounds [x, y, width, height], in the middle. */
export function fitTo(bounds: number[], size: Size): Viewport {
  const [left, top, width, height] = bounds
  const scale = clamp(
    Math.min(size.width / width, size.height / height),
    minScale,
    maxFitScale
  )
  return {
    x: size.width / 2 - (left + width / 2) * scale,
    y: size.height / 2 - (top + height / 2) * scale,
    scale,
  }
}

/** What somebody looks at: this point [x, y] of the drawing in the middle. It holds for a screen of any size. */
export interface Place {
  center: number[]
  scale: number
}

export const placeOf = (view: Viewport, size: Size): Place => ({
  center: [
    (size.width / 2 - view.x) / view.scale,
    (size.height / 2 - view.y) / view.scale,
  ],
  scale: view.scale,
})

export const viewOf = ({ center, scale }: Place, size: Size): Viewport => ({
  x: size.width / 2 - center[0] * scale,
  y: size.height / 2 - center[1] * scale,
  scale,
})

/** Larger or smaller, with what is at the point staying there. */
export function zoomAt(
  view: Viewport,
  point: ScreenPoint,
  factor: number
): Viewport {
  const scale = clamp(view.scale * factor, minScale, maxScale)
  const grown = scale / view.scale
  return {
    x: point.x - (point.x - view.x) * grown,
    y: point.y - (point.y - view.y) * grown,
    scale,
  }
}

export const panBy = (view: Viewport, dx: number, dy: number): Viewport => ({
  ...view,
  x: view.x + dx,
  y: view.y + dy,
})

/** Follows one or more fingers: what was under them stays under them. */
export function follow(
  view: Viewport,
  before: ScreenPoint[],
  after: ScreenPoint[]
): Viewport {
  const [from, to] = [middleOf(before), middleOf(after)]
  const moved = panBy(view, to.x - from.x, to.y - from.y)
  const spread = spreadOf(before, from)
  return spread > 0 ? zoomAt(moved, to, spreadOf(after, to) / spread) : moved
}

function middleOf(points: ScreenPoint[]): ScreenPoint {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  }
}

const spreadOf = (points: ScreenPoint[], middle: ScreenPoint) =>
  points.reduce(
    (sum, point) => sum + Math.hypot(point.x - middle.x, point.y - middle.y),
    0
  )
