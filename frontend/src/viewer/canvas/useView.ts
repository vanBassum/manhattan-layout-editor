import type { RefObject } from "react"

import { useElementSize } from "@/components/useElementSize"
import {
  fitTo,
  placeOf,
  viewOf,
  zoomAt,
  type Place,
  type Viewport,
} from "@/viewer/canvas/viewport"

/**
 * Looks at a drawing in an element. Without a place the whole drawing is in view, also when it grows. Null as long as
 * there is nothing to look at.
 */
export function useView(
  element: RefObject<Element | null>,
  bounds: number[] | undefined,
  place: Place | null,
  changePlace: (update: (current: Place | null) => Place | null) => void
) {
  const size = useElementSize(element)
  const fitted = size && bounds ? fitTo(bounds, size) : null
  const view = size && place ? viewOf(place, size) : fitted
  if (!size || !view) {
    return null
  }

  const move = (update: (from: Viewport) => Viewport) =>
    changePlace((current) =>
      placeOf(update(current ? viewOf(current, size) : (fitted ?? view)), size)
    )
  return {
    size,
    view,
    move,
    zoom: (factor: number) =>
      move((from) =>
        zoomAt(from, { x: size.width / 2, y: size.height / 2 }, factor)
      ),
    fit: () => changePlace(() => null),
  }
}

export type View = NonNullable<ReturnType<typeof useView>>
