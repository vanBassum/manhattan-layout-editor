import { useRef, type RefObject } from "react"

import { oneStep } from "@/components/quantity"
import { stopsOf, useScrollResolution } from "@/components/scrollResolution"
import { useWheel } from "@/components/useWheel"

/** How far the wheel goes for one step, in pixels: one notch of a mouse. */
const notch = 100

/** Within this, in ms, the wheel goes on from its last step: the value itself can come back later than the next one. */
const sameTurn = 500

/** The wheel over a field changes its number, as fine as the scroll resolution says. */
export function useNumberWheel(
  field: RefObject<HTMLElement | null>,
  /** Null when there is no number to change, such as with a formula. */
  value: number | null,
  accepts: (value: number) => boolean,
  onSet: ((value: number) => void) | null
) {
  const [resolution] = useScrollResolution()
  const turn = useRef({ pixels: 0, to: 0, at: -Infinity })
  useWheel(field, (_, turned) => {
    if (!onSet || value === null) return
    const now = performance.now()
    const { pixels, to, at } = turn.current
    const isSameTurn = now - at < sameTurn
    const total = (isSameTurn ? pixels : 0) + turned
    const from = isSameTurn ? to : value
    if (Math.abs(total) < notch) {
      turn.current = { pixels: total, to: from, at: now }
      return
    }
    const next = nextOf(from, total < 0 ? 1 : -1, stopsOf(resolution), accepts)
    turn.current = { pixels: 0, to: next ?? from, at: now }
    if (next !== null) onSet(next)
  })
}

/** The next stop that can be the value, within a decade: a whole number goes from 2 to 3, past 2.2. Null without one. */
function nextOf(
  from: number,
  direction: 1 | -1,
  stops: readonly number[],
  accepts: (value: number) => boolean
): number | null {
  let next = from
  for (let k = 0; k < stops.length; k++) {
    next = oneStep(next, direction, stops)
    if (accepts(next)) return next
  }
  return null
}
