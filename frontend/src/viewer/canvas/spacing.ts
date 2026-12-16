import type { Viewport } from "@/viewer/canvas/viewport"

/** Lines closer together than this, in pixels, are a grey area. */
const closest = 8

/** How far apart the lines are. From far away the solid lines become the fine ones. */
export function gridStep(scale: number, linesPerMajor: number): number {
  let step = 1
  while (step * scale < closest) {
    step *= linesPerMajor
  }
  return step
}

/** The first of 1, 5, 10, 50, 100, … that gives the numbers on a ruler enough room. */
export function rulerStep(scale: number): number {
  const room = 45
  for (let tens = 1; ; tens *= 10) {
    for (const step of [tens, 5 * tens]) {
      if (step * scale >= room) {
        return step
      }
    }
  }
}

/** The multiples of a step, as whole numbers k, that are in view over a length in pixels. */
export function multiplesInView(
  offset: number,
  { scale }: Viewport,
  length: number,
  step: number
): number[] {
  const first = Math.ceil(-offset / scale / step)
  const last = Math.floor((length - offset) / scale / step)
  return Array.from(
    { length: Math.max(0, last - first + 1) },
    (_, k) => first + k
  )
}
