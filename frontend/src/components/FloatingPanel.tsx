import { X } from "lucide-react"
import {
  createContext,
  use,
  useRef,
  type PointerEvent,
  type ReactNode,
} from "react"

import { IconButton } from "@/components/IconButton"
import { useElementSize, type Size } from "@/components/useElementSize"
import { useStored } from "@/settings/useStored"

export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right"

/**
 * Where a panel is, as a part of the room around it: 0 is against the left or top, 1 against the right or bottom. So
 * it stays in its corner when the room changes. A size only once somebody chose one.
 */
interface Place {
  x: number
  y: number
  width?: number
  height?: number
}

const starts: Record<Corner, Place> = {
  "top-left": { x: 0, y: 0 },
  "top-right": { x: 1, y: 0 },
  "bottom-left": { x: 0, y: 1 },
  "bottom-right": { x: 1, y: 1 },
}

/** Between a panel and the edge. */
const margin = 8
const smallest = { width: 140, height: 64 }

interface Layer {
  /** Under which the browser remembers where every panel is. */
  storageKey: string
  size: Size | null
}

const LayerContext = createContext<Layer | null>(null)

/** The room over a graph in which panels float. Only the panels themselves take the mouse. */
export function FloatingLayer({
  storageKey,
  children,
}: {
  storageKey: string
  children: ReactNode
}) {
  const room = useRef<HTMLDivElement>(null)
  const size = useElementSize(room)
  return (
    <div
      ref={room}
      data-floating-layer
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      <LayerContext value={{ storageKey, size }}>{children}</LayerContext>
    </div>
  )
}

interface Props {
  title: string
  /** Where it is until somebody moves it. */
  corner?: Corner
  isResizable?: boolean
  /** Small buttons in its bar, before the cross. */
  actions?: ReactNode
  onClose: () => void
  children: ReactNode
}

/**
 * A small window over a graph, with what is read of it: to move by its bar, to close, and where it helps to make
 * larger. It looks like a probe card in the schematic. Where it is, is remembered for each graph.
 */
export function FloatingPanel({
  title,
  corner = "top-right",
  isResizable = false,
  actions,
  onClose,
  children,
}: Props) {
  const layer = use(LayerContext)!
  const [place, changePlace] = useStored<Place>(
    `${layer.storageKey}.panel.${title}`,
    starts[corner]
  )
  const own = useRef<HTMLElement>(null)
  const ownSize = useElementSize(own)
  const room = layer.size
  const free = {
    width: Math.max(0, (room?.width ?? 0) - (ownSize?.width ?? 0) - 2 * margin),
    height: Math.max(
      0,
      (room?.height ?? 0) - (ownSize?.height ?? 0) - 2 * margin
    ),
  }
  const left = margin + place.x * free.width
  const top = margin + place.y * free.height
  const last = useRef<{ x: number; y: number } | null>(null)

  const follow =
    (move: (dx: number, dy: number) => void) =>
    ({ clientX: x, clientY: y }: PointerEvent) => {
      if (last.current) {
        move(x - last.current.x, y - last.current.y)
        last.current = { x, y }
      }
    }
  const hold = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    last.current = { x: event.clientX, y: event.clientY }
  }
  const letGo = () => (last.current = null)
  const part = (at: number, room: number) =>
    room > 0 ? Math.min(1, Math.max(0, (at - margin) / room)) : 0

  const moveBy = (dx: number, dy: number) =>
    changePlace((current) => ({
      ...current,
      x: part(margin + current.x * free.width + dx, free.width),
      y: part(margin + current.y * free.height + dy, free.height),
    }))
  // The top left stays where it is, whatever room is left beside it.
  const resizeBy = (dx: number, dy: number) => {
    if (!room || !ownSize) {
      return
    }
    const width = Math.min(
      room.width - 2 * margin,
      Math.max(smallest.width, (place.width ?? ownSize.width) + dx)
    )
    const height = Math.min(
      room.height - 2 * margin,
      Math.max(smallest.height, (place.height ?? ownSize.height) + dy)
    )
    changePlace(() => ({
      width,
      height,
      x: part(left, room.width - width - 2 * margin),
      y: part(top, room.height - height - 2 * margin),
    }))
  }

  return (
    <section
      ref={own}
      aria-label={title}
      style={{
        left,
        top,
        width: place.width,
        height: place.height,
        maxHeight: room ? room.height - 2 * margin : undefined,
        maxWidth: room ? room.width - 2 * margin : undefined,
        visibility: room ? undefined : "hidden",
      }}
      className="pointer-events-auto absolute flex flex-col rounded-lg bg-popover/95 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      <header
        className="flex shrink-0 cursor-move touch-none items-center gap-1 border-b py-0.5 pr-0.5 pl-2.5 select-none"
        onPointerDown={hold}
        onPointerMove={follow(moveBy)}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      >
        <span className="flex-1 truncate font-semibold">{title}</span>
        {/* Pressing a button in the bar moves nothing. */}
        <span
          className="flex items-center"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {actions}
          <IconButton
            label={`Close ${title}`}
            size="icon-xs"
            className="text-muted-foreground"
            onClick={onClose}
          >
            <X />
          </IconButton>
        </span>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-2.5 py-1.5">
        {children}
      </div>
      {isResizable && (
        <div
          aria-hidden
          className="absolute right-0 bottom-0 size-3 cursor-nwse-resize touch-none"
          onPointerDown={hold}
          onPointerMove={follow(resizeBy)}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          <svg viewBox="0 0 12 12" className="size-3 text-muted-foreground/60">
            <path d="M11 5L5 11M11 8L8 11" stroke="currentColor" />
          </svg>
        </div>
      )}
    </section>
  )
}
