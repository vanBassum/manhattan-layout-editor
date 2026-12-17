import { useEffect, useRef, useState, type PointerEvent } from "react"

import type { ScreenPoint } from "@/viewer/canvas/viewport"

interface Target {
  /** One of these is not null. */
  part: string | null
  /** The index of a stretch of wire. */
  trace: number | null
  /** Where the mouse came on it, from the corner of the drawing. */
  at: ScreenPoint
}

/**
 * The part or stretch of wire that is looked at more closely: the one under the mouse, or the one that a finger tapped.
 * Gives the handlers for the element around the drawing.
 */
export function useHover() {
  const [target, setTarget] = useState<Target | null>(null)
  /** Where the mouse is, also when nothing is told about it. */
  const under = useRef<Target | null>(null)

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
        if (event.pointerType === "touch" || event.buttons !== 0) {
          return
        }
        const next = targetOf(event)
        if (!isSame(next, under.current)) {
          under.current = next
          setTarget(next)
        }
      },
      onPointerLeave({ pointerType }: PointerEvent) {
        if (pointerType !== "touch") {
          under.current = null
          setTarget(null)
        }
      },
      /** Something else starts: a click, or a drag. After a click the card stays away until the mouse comes back. */
      onPointerDown(event: PointerEvent) {
        setTarget(event.pointerType === "touch" ? targetOf(event) : null)
      },
    },
  }
}

const isSame = (a: Target | null, b: Target | null) =>
  a?.part === b?.part && a?.trace === b?.trace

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
