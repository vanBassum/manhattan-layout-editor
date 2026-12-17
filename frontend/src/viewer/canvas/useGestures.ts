import {
  useEffect,
  useRef,
  type PointerEvent,
  type MouseEvent,
  type RefObject,
} from "react"

import type { ScreenPoint } from "@/components/cardPlace"
import { follow, zoomAt, type Viewport } from "@/viewer/canvas/viewport"

/** A hand is never quite still: closer than this, in pixels, is a click and not a drag. */
const dragFrom = 4

/**
 * Moves the view with the mouse or with fingers, and tells a click from a drag. Gives the handlers for the element.
 * `move` gets a function from the view as it is to the view as it becomes.
 */
export function useGestures(
  ref: RefObject<Element | null>,
  move: (update: (view: Viewport) => Viewport) => void,
  onClick: (target: Element) => void
) {
  const pointers = useRef(new Map<number, ScreenPoint>())
  const start = useRef<ScreenPoint>({ x: 0, y: 0 })
  const dragging = useRef(false)

  function positionIn(event: { clientX: number; clientY: number }) {
    const { left, top } = ref.current!.getBoundingClientRect()
    return { x: event.clientX - left, y: event.clientY - top }
  }

  // React listens to the wheel without the right to stop the page from zooming along.
  const latestMove = useRef(move)
  useEffect(() => {
    latestMove.current = move
  })
  useEffect(() => {
    const element = ref.current!
    function zoom(event: Event) {
      const wheel = event as WheelEvent
      wheel.preventDefault()
      const { left, top } = element.getBoundingClientRect()
      const point = { x: wheel.clientX - left, y: wheel.clientY - top }
      const pixels = wheel.deltaY * (wheel.deltaMode === 1 ? 30 : 1)
      // Two fingers on a touchpad come in as a wheel with Ctrl, in much smaller steps.
      const factor = Math.exp(-pixels * (wheel.ctrlKey ? 0.01 : 0.0015))
      latestMove.current((view) => zoomAt(view, point, factor))
    }
    element.addEventListener("wheel", zoom, { passive: false })
    return () => element.removeEventListener("wheel", zoom)
  }, [ref])

  return {
    onPointerDown(event: PointerEvent) {
      if (event.button !== 0 && event.button !== 1) {
        return
      }
      if (pointers.current.size === 0) {
        start.current = positionIn(event)
        dragging.current = false
      }
      pointers.current.set(event.pointerId, positionIn(event))
    },

    onPointerMove(event: PointerEvent) {
      if (!pointers.current.has(event.pointerId)) {
        return
      }
      const position = positionIn(event)
      const { x, y } = start.current
      if (!dragging.current) {
        if (Math.hypot(position.x - x, position.y - y) < dragFrom) {
          return
        }
        dragging.current = true
      }
      // From here on the drag goes on outside the element too.
      ref.current!.setPointerCapture(event.pointerId)
      const before = [...pointers.current.values()]
      pointers.current.set(event.pointerId, position)
      const after = [...pointers.current.values()]
      move((view) => follow(view, before, after))
    },

    onPointerUp: forget,
    onPointerCancel: forget,
    onPointerLeave: forget,

    onClick(event: MouseEvent) {
      if (!dragging.current) {
        onClick(event.target as Element)
      }
    },
  }

  function forget(event: PointerEvent) {
    pointers.current.delete(event.pointerId)
  }
}
