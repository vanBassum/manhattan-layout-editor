import { TriangleAlert, X } from "lucide-react"
import { useRef, type PointerEvent, type ReactNode } from "react"

import { IconButton } from "@/components/IconButton"
import type { ScreenPoint } from "@/components/cardPlace"

export const cardWidth = 232

interface Props {
  title: string
  subtitle?: string
  isWarned: boolean
  /** On the screen, in the drawing. */
  at: ScreenPoint
  onMove: (dx: number, dy: number) => void
  onClose: () => void
  children: ReactNode
}

/** A card that stays until somebody closes it, to keep something in sight and to set it. It can be put elsewhere. */
export function ProbeCard({
  title,
  subtitle,
  isWarned,
  at,
  onMove,
  onClose,
  children,
}: Props) {
  const last = useRef<ScreenPoint | null>(null)

  function onPointerMove({ clientX: x, clientY: y }: PointerEvent) {
    if (last.current) {
      onMove(x - last.current.x, y - last.current.y)
      last.current = { x, y }
    }
  }

  return (
    <section
      aria-label={`Probe on ${title}`}
      style={{ width: cardWidth, left: at.x, top: at.y }}
      className="absolute z-[6] rounded-lg bg-popover text-xs text-popover-foreground shadow-md ring-1 ring-primary/50"
    >
      <header
        className="flex cursor-move touch-none items-center gap-1.5 border-b py-1 pr-1 pl-3 select-none"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          last.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      >
        <span className="text-[13px] font-semibold">{title}</span>
        <span className="flex-1 truncate text-muted-foreground">
          {subtitle}
        </span>
        {isWarned && (
          <TriangleAlert aria-label="Warning" className="size-4 text-warning" />
        )}
        <IconButton
          label={`Close ${title}`}
          size="icon-xs"
          className="text-muted-foreground"
          // The cross is in the bar to move it with, but pressing it moves nothing.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onClose}
        >
          <X />
        </IconButton>
      </header>
      <div className="px-3 pt-1 pb-2 *:min-h-5.5">{children}</div>
    </section>
  )
}
