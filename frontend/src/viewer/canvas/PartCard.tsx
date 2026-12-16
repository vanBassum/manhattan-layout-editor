import { useRef, type ReactNode } from "react"

import { useElementSize, type Size } from "@/components/useElementSize"
import type { View } from "@/viewer/canvas/useView"
import type { DesignPart } from "@/viewer/design"

const width = 208
/** Between the part and the card, and between the card and the edge of the drawing, in pixels. */
const gap = 10

/** More about a part, beside it in the drawing: on the side where there is room. */
export function PartCard({
  part: { reference, value, component, area },
  view: { view, size },
  children,
}: {
  part: DesignPart
  view: View
  children: ReactNode
}) {
  const card = useRef<HTMLDivElement>(null)
  const height = useElementSize(card)?.height
  if (!area) {
    return null
  }
  const at = placeBeside(
    {
      left: view.x + area[0] * view.scale,
      top: view.y + area[1] * view.scale,
      right: view.x + (area[0] + area[2]) * view.scale,
      bottom: view.y + (area[1] + area[3]) * view.scale,
    },
    { width, height: height ?? 0 },
    size
  )

  return (
    <div
      ref={card}
      role="dialog"
      aria-label={reference}
      data-card
      style={{
        width,
        ...at,
        visibility: height === undefined ? "hidden" : undefined,
      }}
      className="absolute z-10 rounded-lg bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      <p className="flex items-baseline gap-1.5 pb-0.5">
        <span className="text-[13px] font-semibold">{reference}</span>
        <span className="truncate text-muted-foreground">
          {value || component}
        </span>
      </p>
      <div className="*:min-h-5.5">{children}</div>
    </div>
  )
}

/** Right of it, else left, and on a narrow screen under or above it. Never over the edge. */
function placeBeside(
  part: { left: number; top: number; right: number; bottom: number },
  card: Size,
  space: Size
) {
  const within = (at: number, length: number, room: number) =>
    Math.max(gap, Math.min(at, room - length - gap))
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
