import type { Size } from "@/components/useElementSize"

export interface ScreenPoint {
  x: number
  y: number
}

/** Between what it is about and the card, and between the card and the edge of the drawing, in pixels. */
const gap = 10

const within = (at: number, length: number, room: number) =>
  Math.max(gap, Math.min(at, room - length - gap))

/** Diagonally from the point: a wire through it goes straight on, so the card does not cover it. */
export const placeNear = (point: ScreenPoint, card: Size, space: Size) => ({
  left:
    point.x + card.width + 2 * gap <= space.width
      ? point.x + gap
      : within(point.x - gap - card.width, card.width, space.width),
  top:
    point.y + card.height + 2 * gap <= space.height
      ? point.y + gap
      : within(point.y - gap - card.height, card.height, space.height),
})
