import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { Point } from '../../model/types'
import type { ProbeRow } from '../../simulation/probe'
import { formatQuantity } from '../quantity'

// Readings of the operating point on the schematic: those of whatever the pointer rests on, beside it,
// and those of what was clicked, in a window that stays open until it is closed.

/** What the probe reads: a net's voltage or a part's readings, under a title. */
export interface Readings {
  title: string
  rows: ProbeRow[]
}

/** A reading per row: its name and its value with unit. */
export function ReadingRows({ rows }: { rows: ProbeRow[] }) {
  return (
    <dl className="probe-readings">
      {rows.map((row) => (
        <div key={row.name}>
          <dt>{row.name}</dt>
          <dd>{formatQuantity(row.value, row.unit)}</dd>
        </div>
      ))}
    </dl>
  )
}

interface HoverReadingsProps extends Readings {
  /** The pointer, relative to the schematic view. */
  at: Point
  /** The schematic view's width in pixels: near its right edge the readings go left of the pointer. */
  viewWidth: number
}

/** Room the hover readings need beside the pointer, in pixels. */
const HOVER_ROOM = 180

/** The operating point of the net or part under the pointer, beside it; it lets the pointer through. */
export function HoverReadings({ title, rows, at, viewWidth }: HoverReadingsProps) {
  const side = at.x + 16 + HOVER_ROOM <= viewWidth ? { left: at.x + 16 } : { right: Math.max(8, viewWidth - at.x + 16) }
  return (
    <div className="hover-readings" style={{ ...side, top: at.y + 16 }} role="tooltip">
      <div className="hover-readings-title">{title}</div>
      <ReadingRows rows={rows} />
    </div>
  )
}

/** Room an open readings window needs, in pixels: it is placed so that this much stays in the view. */
export const POPUP_ROOM = { width: 220, height: 90 }

/** Where a readings window opens for a click at `at`: beside it, inside the view. */
export function popupPlace(at: Point, view: { width: number; height: number }): Point {
  const x = at.x + 16 + POPUP_ROOM.width <= view.width ? at.x + 16 : at.x - 16 - POPUP_ROOM.width
  return { x: Math.max(8, Math.min(x, view.width - POPUP_ROOM.width)), y: Math.max(8, Math.min(at.y + 16, view.height - POPUP_ROOM.height)) }
}

interface ProbePopupProps extends Readings {
  /** Its top left corner, relative to the schematic view. */
  at: Point
  /** Moves it: dragging its title bar. */
  onMove: (at: Point) => void
  onClose: () => void
}

/** The readings of a clicked net or part, in a window that is dragged by its title and closed with its cross. */
export function ProbePopup({ title, rows, at, onMove, onClose }: ProbePopupProps) {
  const drag = useRef<{ x: number; y: number; at: Point } | null>(null)
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    drag.current = { x: e.clientX, y: e.clientY, at }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d) onMove({ x: d.at.x + e.clientX - d.x, y: d.at.y + e.clientY - d.y })
  }
  const up = () => {
    drag.current = null
  }
  return (
    <div className="probe-popup" style={{ left: at.x, top: at.y }} role="dialog" aria-label={`Readings of ${title}`}>
      <div className="probe-popup-title" title="Drag to move" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span>{title}</span>
        <button className="icon-button" aria-label="Close" title="Close" onClick={onClose}>
          ×
        </button>
      </div>
      {rows.length > 0 ? <ReadingRows rows={rows} /> : <p className="muted">No readings for this part.</p>}
    </div>
  )
}
