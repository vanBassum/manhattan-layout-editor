import { useEffect, useEffectEvent, type RefObject } from "react"

import type { ScreenPoint } from "@/components/cardPlace"

/** Listens to the wheel over an element, in place of the page that would scroll. */
export function useWheel(
  element: RefObject<HTMLElement | null>,
  onWheel: (at: ScreenPoint, turned: number) => void
) {
  const turn = useEffectEvent((event: WheelEvent) => {
    event.preventDefault()
    const { left, top } = element.current!.getBoundingClientRect()
    const pixels = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY
    onWheel({ x: event.clientX - left, y: event.clientY - top }, pixels)
  })
  useEffect(() => {
    // React listens in a way that cannot stop the page from scrolling.
    const listener = (event: WheelEvent) => turn(event)
    const target = element.current!
    target.addEventListener("wheel", listener, { passive: false })
    return () => target.removeEventListener("wheel", listener)
  }, [element])
}
