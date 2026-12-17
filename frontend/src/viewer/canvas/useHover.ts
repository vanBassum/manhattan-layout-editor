import { useEffect, useRef, useState, type PointerEvent } from "react"

import type { ScreenPoint } from "@/viewer/canvas/viewport"

/** How long the mouse has to stay on a part, in ms: on its way to something else it opens nothing. */
const openAfter = 300

/** How long it can be beside it, to get from the part to its card. */
const closeAfter = 250

interface Target {
  /** One of these is not null. */
  part: string | null
  /** The index of a stretch of wire. */
  trace: number | null
  /** Where the mouse came on it, from the corner of the drawing. */
  at: ScreenPoint
}

/**
 * The part or stretch of wire that is looked at more closely: the one under the mouse, or the one that a finger tapped. It stays as long as
 * the mouse is on its card. Gives the handlers for the element around the drawing and the card.
 */
export function useHover() {
  const [target, setTarget] = useState<Target | null>(null)
  /** Where the mouse is. */
  const under = useRef<Target | null>(null)
  const timer = useRef<number>(undefined)

  function change(next: Target | null, after: number) {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setTarget(next), after)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    function onKeyDown({ key }: KeyboardEvent) {
      if (key === "Escape") {
        setTarget(null)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return {
    target,
    handlers: {
      onPointerOver(event: PointerEvent) {
        const { pointerType, buttons } = event
        if (pointerType === "touch" || buttons !== 0) {
          return
        }
        const next = isOnCard(event) ? target : targetOf(event)
        if (!isSame(next, under.current) || isSame(next, target)) {
          under.current = next
          // What is open stays where it is.
          change(
            isSame(next, target) ? target : next,
            next === null ? closeAfter : openAfter
          )
        }
      },
      onPointerLeave({ pointerType }: PointerEvent) {
        if (pointerType !== "touch") {
          under.current = null
          change(null, closeAfter)
        }
      },
      /** Something else starts: a click, or a drag. After a click the card stays away until the mouse comes back. */
      onPointerDown(event: PointerEvent) {
        if (!isOnCard(event)) {
          change(event.pointerType === "touch" ? targetOf(event) : null, 0)
        }
      },
    },
  }
}

const isSame = (a: Target | null, b: Target | null) =>
  a?.part === b?.part && a?.trace === b?.trace

const isOnCard = ({ target }: PointerEvent) =>
  (target as Element).closest("[data-card]") !== null

function targetOf({
  target,
  currentTarget,
  clientX,
  clientY,
}: PointerEvent): Target | null {
  const { part, trace } =
    (target as Element).closest<SVGElement>("[data-part], [data-trace]")
      ?.dataset ?? {}
  if (part === undefined && trace === undefined) {
    return null
  }
  const { left, top } = currentTarget.getBoundingClientRect()
  return {
    part: part ?? null,
    trace: trace === undefined ? null : Number(trace),
    at: { x: clientX - left, y: clientY - top },
  }
}
