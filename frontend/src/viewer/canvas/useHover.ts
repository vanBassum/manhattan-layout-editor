import { useEffect, useRef, useState, type PointerEvent } from "react"

/** How long the mouse has to stay on a part, in ms: on its way to something else it opens nothing. */
const openAfter = 300

/** How long it can be beside it, to get from the part to its card. */
const closeAfter = 250

/**
 * The part that is looked at more closely: the one under the mouse, or the one that a finger tapped. It stays as long as
 * the mouse is on its card. Gives the handlers for the element around the drawing and the card.
 */
export function useHover() {
  const [part, setPart] = useState<string | null>(null)
  /** Where the mouse is. */
  const under = useRef<string | null>(null)
  const timer = useRef<number>(undefined)

  function change(next: string | null, after: number) {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPart(next), after)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    function onKeyDown({ key }: KeyboardEvent) {
      if (key === "Escape") {
        setPart(null)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return {
    part,
    handlers: {
      onPointerOver({ target, pointerType, buttons }: PointerEvent) {
        if (pointerType === "touch" || buttons !== 0) {
          return
        }
        const next = isOnCard(target) ? part : partAt(target)
        if (next !== under.current || next === part) {
          under.current = next
          change(next, next === null ? closeAfter : openAfter)
        }
      },
      onPointerLeave({ pointerType }: PointerEvent) {
        if (pointerType !== "touch") {
          under.current = null
          change(null, closeAfter)
        }
      },
      /** Something else starts: a click, or a drag. After a click the card stays away until the mouse comes back. */
      onPointerDown({ target, pointerType }: PointerEvent) {
        if (!isOnCard(target)) {
          change(pointerType === "touch" ? partAt(target) : null, 0)
        }
      },
    },
  }
}

const isOnCard = (target: EventTarget) =>
  (target as Element).closest("[data-card]") !== null

const partAt = (target: EventTarget) =>
  (target as Element).closest<SVGElement>("[data-part]")?.dataset.part ?? null
