import { cn } from "cn"
import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react"

import {
  edges,
  grid,
  stretchFree,
  type Edge,
  type Placement,
  type Rect,
} from "@/bench/layout"
import { Panel } from "@/bench/Panel"
import { useElementSize } from "@/components/useElementSize"

export interface BoardItem {
  placement: Placement
  title: string
  icon: ReactNode
  content: ReactNode
}

interface Props {
  items: BoardItem[]
  maximizedId: string | null
  /** A panel wants another place or size; the layout decides whether there is room. */
  onPlace: (id: string, to: Rect) => void
  onToggleMaximized: (id: string) => void
}

interface Drag {
  id: string
  mode: "move" | Edge
  pointer: { x: number; y: number }
  from: Rect
}

/**
 * The grips that resize a panel: thin strips along the sides and squares on the corners. They lie in the gap
 * around the card and a few pixels over its edge, where a window has them too.
 */
const grips: Record<Edge, string> = {
  n: "inset-x-3 top-0 h-2.5 cursor-ns-resize",
  s: "inset-x-3 bottom-0 h-2.5 cursor-ns-resize",
  e: "inset-y-3 right-0 w-2.5 cursor-ew-resize",
  w: "inset-y-3 left-0 w-2.5 cursor-ew-resize",
  nw: "top-0 left-0 size-3 cursor-nwse-resize",
  se: "right-0 bottom-0 size-3 cursor-nwse-resize",
  ne: "top-0 right-0 size-3 cursor-nesw-resize",
  sw: "bottom-0 left-0 size-3 cursor-nesw-resize",
}

/** Where a rectangle of cells is, as a share of the board: it grows and shrinks with the window. */
const position = ({ x, y, w, h }: Rect): CSSProperties => ({
  left: `${(x / grid.cols) * 100}%`,
  top: `${(y / grid.rows) * 100}%`,
  width: `${(w / grid.cols) * 100}%`,
  height: `${(h / grid.rows) * 100}%`,
})

/**
 * The bench: a grid that fills the screen, with the panels on it. Drag a title bar to move a panel and any
 * side or corner to resize it, like a window; it snaps to the cells and never covers another panel.
 */
export function Board({
  items,
  maximizedId,
  onPlace,
  onToggleMaximized,
}: Props) {
  const board = useRef<HTMLDivElement>(null)
  const size = useElementSize(board)
  const [drag, setDrag] = useState<Drag | null>(null)

  function handles(item: BoardItem, mode: Drag["mode"]) {
    return {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setDrag({
          id: item.placement.id,
          mode,
          pointer: { x: event.clientX, y: event.clientY },
          from: item.placement,
        })
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        if (
          !drag ||
          drag.id !== item.placement.id ||
          drag.mode !== mode ||
          !size
        )
          return
        const dx = Math.round(
          ((event.clientX - drag.pointer.x) / size.width) * grid.cols
        )
        const dy = Math.round(
          ((event.clientY - drag.pointer.y) / size.height) * grid.rows
        )
        const { x, y, w, h } = drag.from
        onPlace(
          drag.id,
          mode === "move"
            ? { x: x + dx, y: y + dy, w, h }
            : stretchFree(
                items.map((i) => i.placement),
                drag.id,
                drag.from,
                mode,
                dx,
                dy
              )
        )
      },
      onPointerUp: () => setDrag(null),
      onPointerCancel: () => setDrag(null),
    }
  }

  return (
    <div className="relative size-full bg-muted p-3">
      <div
        ref={board}
        className="relative size-full"
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in oklch, var(--color-foreground) 14%, transparent) 1.2px, transparent 1.2px)",
          backgroundSize: `${100 / grid.cols}% ${100 / grid.rows}%`,
          backgroundPosition: "0 0",
        }}
      >
        {items.map((item) => {
          const id = item.placement.id
          const isMaximized = id === maximizedId
          const isActive = drag?.id === id
          return (
            <div
              key={id}
              className={cn(
                "absolute p-1.5",
                !isActive &&
                  "transition-[left,top,width,height] duration-150 ease-out",
                isMaximized && "z-20",
                isActive && "z-10",
                maximizedId && !isMaximized && "invisible"
              )}
              style={position(
                isMaximized
                  ? { x: 0, y: 0, w: grid.cols, h: grid.rows }
                  : item.placement
              )}
            >
              <Panel
                title={item.title}
                icon={item.icon}
                isMaximized={isMaximized}
                isActive={isActive}
                onToggleMaximized={() => onToggleMaximized(id)}
                moveHandle={handles(item, "move")}
              >
                {item.content}
              </Panel>
              {!isMaximized &&
                edges.map((edge) => (
                  <div
                    key={edge}
                    {...handles(item, edge)}
                    role="separator"
                    aria-label={`Resize ${item.title} (${edge})`}
                    className={cn("absolute z-10 touch-none", grips[edge])}
                  />
                ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
