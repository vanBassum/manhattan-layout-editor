import type { Size } from "@/components/useElementSize"
import { gridStep, multiplesInView } from "@/viewer/canvas/spacing"
import type { Viewport } from "@/viewer/canvas/viewport"

const fine = "light-dark(#d5d9de, #262b31)"
const solid = "light-dark(#d5d9de, #333941)"
const axis = "light-dark(#8b96a3, #5d6773)"

interface Props {
  view: Viewport
  size: Size
  linesPerMajor: number
  /** Whether the lines through the origin stand out. */
  hasAxes: boolean
  opacity: number
}

/** A line at every step: dashed, and solid for every few of them. */
export function Grid({ view, size, linesPerMajor, hasAxes, opacity }: Props) {
  const step = gridStep(view.scale, linesPerMajor)
  // A pixel is sharp when a line runs through the middle of it.
  const sharp = (pixels: number) => Math.round(pixels) + 0.5
  // The dashes start at a fixed point of the drawing, so that they move along with it.
  const columns = multiplesInView(view.x, view, size.width, step).map((k) => ({
    k,
    d: `M${sharp(view.x + k * step * view.scale)} ${(view.y % 5) - 5}V${size.height}`,
  }))
  const rows = multiplesInView(view.y, view, size.height, step).map((k) => ({
    k,
    d: `M${(view.x % 5) - 5} ${sharp(view.y + k * step * view.scale)}H${size.width}`,
  }))
  const lines = [...columns, ...rows]
  const pathOf = (belongs: (k: number) => boolean) =>
    lines
      .filter(({ k }) => belongs(k))
      .map(({ d }) => d)
      .join("")

  return (
    <g className="pointer-events-none" opacity={opacity} aria-hidden>
      <path
        d={pathOf((k) => k % linesPerMajor !== 0)}
        stroke={fine}
        strokeDasharray="2 3"
      />
      <path d={pathOf((k) => k % linesPerMajor === 0)} stroke={solid} />
      {hasAxes && <path d={pathOf((k) => k === 0)} stroke={axis} />}
    </g>
  )
}
