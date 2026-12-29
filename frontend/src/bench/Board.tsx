import { cn } from "cn"
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react"

import {
  boundsOf,
  cell,
  edges,
  stretchFree,
  type Edge,
  type Placement,
  type Rect,
} from "@/bench/layout"
import { Panel } from "@/bench/Panel"
import { fitView, levelFrom, zoomAround } from "@/bench/view"
import { ZoomControls } from "@/bench/ZoomControls"
import { useElementSize } from "@/components/useElementSize"
import type { Viewport } from "@/viewer/canvas/viewport"

export interface BoardItem {
  placement: Placement
  title: string
  icon: ReactNode
  content: ReactNode
  /** The part of the title that can be changed. */
  name?: {
    value: string
    taken: string[]
    onRename: ((name: string) => void) | null
  }
  /** Its content grows and shrinks with the bench, as a drawing does; else only the panel does. */
  zoomsAlong?: boolean
  /** Takes it off the bench; left out when it cannot go. */
  onRemove?: () => void
}

interface Props {
  items: BoardItem[]
  maximizedId: string | null
  /** A panel wants another place or size; the layout decides whether there is room. */
  onPlace: (id: string, to: Rect) => void
  onToggleMaximized: (id: string) => void
  /** Where the bench is looked at, and how far zoomed. */
  view: Viewport
  onView: (update: (view: Viewport) => Viewport) => void
  /** Whether the wheel zooms the bench, over the panels too; if not, it is for what is on the panels. */
  wheelZooms: boolean
  onToggleWheel: () => void
  /** Something dragged from outside is dropped on the bench, at this cell. Left out: nothing can be dropped. */
  onDrop?: (data: DataTransfer, at: { x: number; y: number }) => void
}

type Drag =
  | {
      id: string
      mode: "move" | Edge
      pointer: { x: number; y: number }
      from: Rect
    }
  | { mode: "pan"; pointer: { x: number; y: number }; from: Viewport }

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

/** Where a rectangle of cells is on the bench, in pixels at 100%. */
/**
 * Where a panel is on the screen. Only its place and size follow the zoom: what is in it keeps its size on the
 * screen, so text, buttons and title bars stay readable, and a small panel shows less.
 */
const position = ({ x, y, w, h }: Rect, view: Viewport): CSSProperties => ({
  left: view.x + x * cell * view.scale,
  top: view.y + y * cell * view.scale,
  width: w * cell * view.scale,
  height: h * cell * view.scale,
})

/** Whether a pointer event is on a panel, which then has it to itself. */
const isOnPanel = (target: EventTarget) =>
  target instanceof Element && target.closest("[data-panel]") !== null

/**
 * The bench: a grid of square cells with the panels on it. Drag the bench to move it, and the wheel zooms it; drag a
 * title bar to move a panel and any side or corner to resize it, like a window. Panels snap to the cells and never
 * cover each other. A panel that fills the bench fills what is in view, and leaves the layout as it is.
 */
export function Board({
  items,
  maximizedId,
  onPlace,
  onToggleMaximized,
  view,
  onView,
  onDrop,
  wheelZooms,
  onToggleWheel,
}: Props) {
  const board = useRef<HTMLDivElement>(null)
  const size = useElementSize(board)
  const [drag, setDrag] = useState<Drag | null>(null)
  const step = cell * view.scale

  // React listens to the wheel without the right to stop the page from scrolling along.
  const latestView = useRef(onView)
  const isFilled = useRef(false)
  const isWheelOn = useRef(wheelZooms)
  useEffect(() => {
    latestView.current = onView
    isFilled.current = maximizedId !== null
    isWheelOn.current = wheelZooms
  })
  useEffect(() => {
    const element = board.current!
    // The wheel turns until it has gone one notch, then the bench zooms one step.
    let turned = 0
    // Over a panel too, before what is on it gets the wheel: a schematic zooms by itself only when it fills the bench.
    function zoom(event: WheelEvent) {
      // Off, the wheel is for what is on the panels, and over the bench itself it does nothing.
      if (isFilled.current || !isWheelOn.current) return
      // A field with a number always has the wheel to itself.
      if ((event.target as Element).closest("[data-takes-wheel]")) return
      event.preventDefault()
      event.stopPropagation()
      const { left, top } = element.getBoundingClientRect()
      const point = { x: event.clientX - left, y: event.clientY - top }
      const pixels = event.deltaY * (event.deltaMode === 1 ? 30 : 1)
      // Two fingers on a touchpad come in as a wheel with Ctrl, in much smaller steps.
      turned += pixels * (event.ctrlKey ? 5 : 1)
      if (Math.abs(turned) < 100) return
      const steps = turned < 0 ? 1 : -1
      turned = 0
      latestView.current((now) =>
        zoomAround(now, point, levelFrom(now.scale, steps))
      )
    }
    element.addEventListener("wheel", zoom, { capture: true, passive: false })
    return () => element.removeEventListener("wheel", zoom, { capture: true })
  }, [])

  function zoomTo(scale: (now: number) => number) {
    if (!size) return
    const middle = { x: size.width / 2, y: size.height / 2 }
    onView((now) => zoomAround(now, middle, scale(now.scale)))
  }

  function handles(item: BoardItem, mode: "move" | Edge) {
    return {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.button !== 0) return
        event.stopPropagation()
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
          drag.mode === "pan" ||
          drag.id !== item.placement.id ||
          drag.mode !== mode
        )
          return
        const dx = Math.round((event.clientX - drag.pointer.x) / step)
        const dy = Math.round((event.clientY - drag.pointer.y) / step)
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

  const maximized = items.find((item) => item.placement.id === maximizedId)
  const activeId = drag && drag.mode !== "pan" ? drag.id : null

  function panel(item: BoardItem, isMaximized: boolean) {
    const id = item.placement.id
    return (
      <Panel
        title={item.title}
        icon={item.icon}
        isMaximized={isMaximized}
        isActive={id === activeId}
        onToggleMaximized={() => onToggleMaximized(id)}
        onRemove={item.onRemove}
        moveHandle={handles(item, "move")}
        contentScale={item.zoomsAlong && !isMaximized ? view.scale : 1}
        name={item.name}
      >
        {item.content}
      </Panel>
    )
  }

  return (
    <div
      ref={board}
      aria-label="Bench"
      className={cn(
        "relative size-full touch-none overflow-hidden bg-muted",
        drag?.mode === "pan" && "cursor-grabbing"
      )}
      style={{
        backgroundImage:
          "radial-gradient(color-mix(in oklch, var(--color-foreground) 14%, transparent) 1.2px, transparent 1.2px)",
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: `${view.x - step / 2}px ${view.y - step / 2}px`,
      }}
      onPointerDown={(event) => {
        // A list that opens from a panel is elsewhere in the page, but its events come here through React too.
        const isOnBench = event.currentTarget.contains(event.target as Node)
        if (event.button !== 0 || !isOnBench || isOnPanel(event.target)) return
        if (maximized) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setDrag({
          mode: "pan",
          pointer: { x: event.clientX, y: event.clientY },
          from: view,
        })
      }}
      onPointerMove={(event) => {
        if (drag?.mode !== "pan") return
        const { from, pointer } = drag
        onView(() => ({
          ...from,
          x: from.x + event.clientX - pointer.x,
          y: from.y + event.clientY - pointer.y,
        }))
      }}
      onDragOver={(event) => {
        if (!onDrop) return
        event.preventDefault()
        event.dataTransfer.dropEffect = "copy"
      }}
      onDrop={(event) => {
        if (!onDrop) return
        event.preventDefault()
        const { left, top } = event.currentTarget.getBoundingClientRect()
        onDrop(event.dataTransfer, {
          x: Math.floor((event.clientX - left - view.x) / step),
          y: Math.floor((event.clientY - top - view.y) / step),
        })
      }}
      onPointerUp={() => drag?.mode === "pan" && setDrag(null)}
      onPointerCancel={() => drag?.mode === "pan" && setDrag(null)}
    >
      <div className="absolute inset-0">
        {items.map((item) => {
          const id = item.placement.id
          const isActive = id === activeId
          return (
            <div
              key={id}
              data-panel
              className={cn(
                "absolute p-1.5",
                isActive && "z-10",
                maximized && "invisible"
              )}
              style={position(item.placement, view)}
            >
              {/* Filling the bench, it is not here, but over the bench: one of it at a time. */}
              {item !== maximized && panel(item, false)}
              {edges.map((edge) => (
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
      {maximized ? (
        <div data-panel className="absolute inset-0 z-20 p-3">
          {panel(maximized, true)}
        </div>
      ) : (
        <div
          data-panel
          className="absolute right-3 bottom-3 z-20 flex items-center gap-2"
        >
          <ZoomControls
            scale={view.scale}
            onZoomOut={() => zoomTo((now) => levelFrom(now, -1))}
            onZoomIn={() => zoomTo((now) => levelFrom(now, 1))}
            onReset={() => zoomTo(() => 1)}
            wheelZooms={wheelZooms}
            onToggleWheel={onToggleWheel}
            onFit={() =>
              size &&
              onView(() =>
                fitView(boundsOf(items.map((i) => i.placement)), size)
              )
            }
          />
        </div>
      )}
    </div>
  )
}
