import type { Size } from "@/components/useElementSize"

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

/** Right of it, else left, and on a narrow screen under or above it. Never over the edge. */
export function placeBeside(part: ScreenBox, card: Size, space: Size) {
  const besideIt = {
    top: within(
      (part.top + part.bottom - card.height) / 2,
      card.height,
      space.height
    ),
  }
  if (part.right + gap + card.width + gap <= space.width) {
    return { left: Math.max(gap, part.right + gap), ...besideIt }
  }
  if (part.left - gap - card.width >= gap) {
    return {
      left: within(part.left - gap - card.width, card.width, space.width),
      ...besideIt,
    }
  }
  const under = part.bottom + gap
  return {
    left: within(
      (part.left + part.right - card.width) / 2,
      card.width,
      space.width
    ),
    top: within(
      under + card.height + gap <= space.height
        ? under
        : part.top - gap - card.height,
      card.height,
      space.height
    ),
  }
}

/**
 * The wanted place, or else the closest one where the card covers none of the others. Without any it gets the wanted one
 * all the same: it can be moved.
 */
export function freePlace(
  wanted: { left: number; top: number },
  card: Size,
  space: Size,
  others: { left: number; top: number }[]
) {
  const isFree = ({ left, top }: typeof wanted) =>
    others.every(
      (other) =>
        Math.abs(other.left - left) >= card.width + gap / 2 ||
        Math.abs(other.top - top) >= card.height + gap / 2
    )
  // Right beside the others, and at the edges of the drawing.
  const lefts = [
    wanted.left,
    gap,
    space.width - card.width - gap,
    ...others.flatMap(({ left }) => [
      left - card.width - gap,
      left + card.width + gap,
    ]),
  ].filter((left) => left >= gap && left + card.width + gap <= space.width)
  const tops = [
    wanted.top,
    gap,
    space.height - card.height - gap,
    ...others.flatMap(({ top }) => [
      top - card.height - gap,
      top + card.height + gap,
    ]),
  ].filter((top) => top >= gap && top + card.height + gap <= space.height)
  const distance = ({ left, top }: typeof wanted) =>
    Math.hypot(left - wanted.left, top - wanted.top)
  return isFree(wanted)
    ? wanted
    : (lefts
        .flatMap((left) => tops.map((top) => ({ left, top })))
        .filter(isFree)
        .sort((a, b) => distance(a) - distance(b))[0] ?? wanted)
}
