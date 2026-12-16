import { cn } from "cn"
import { useRef, type KeyboardEvent, type PointerEvent } from "react"

const narrowest = 180
const widest = 560

interface Props {
  /** The side of the drawing that the panel is on; the handle is between them. */
  side: "left" | "right"
  label: string
  width: number
  onResize: (width: number) => void
}

/** The edge of a panel, to drag or to move with the arrow keys. */
export function ResizeHandle({ side, label, width, onResize }: Props) {
  const start = useRef({ x: 0, width })
  const outward = side === "left" ? 1 : -1
  const resize = (to: number) =>
    onResize(Math.round(Math.min(widest, Math.max(narrowest, to))))

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    start.current = { x: event.clientX, width }
  }
  function onPointerMove(event: PointerEvent) {
    if (event.buttons !== 0) {
      const moved = event.clientX - start.current.x
      resize(start.current.width + moved * outward)
    }
  }
  function onKeyDown({ key }: KeyboardEvent) {
    if (key === "ArrowLeft" || key === "ArrowRight") {
      resize(width + (key === "ArrowRight" ? 16 : -16) * outward)
    }
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={narrowest}
      aria-valuemax={widest}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      className={cn(
        "absolute inset-y-2 hidden w-2 cursor-col-resize touch-none rounded-full outline-none after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 after:rounded-full hover:after:bg-primary/60 focus-visible:after:bg-primary active:after:bg-primary md:block",
        side === "left" ? "-right-[9px]" : "-left-[9px]"
      )}
    />
  )
}
