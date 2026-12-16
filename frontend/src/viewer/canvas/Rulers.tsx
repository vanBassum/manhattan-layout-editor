import type { Size } from "@/components/useElementSize"
import { gridStep, multiplesInView, rulerStep } from "@/viewer/canvas/spacing"
import type { Viewport } from "@/viewer/canvas/viewport"

const thickness = 18
const ink = "light-dark(#6b7580, #8a939d)"

/** The coordinates in mm along the top and the left. */
export function Rulers({ view, size }: { view: Viewport; size: Size }) {
  const step = rulerStep(view.scale)
  const columns = multiplesInView(view.x, view, size.width, step)
  const rows = multiplesInView(view.y, view, size.height, step)
  const xOf = (k: number) => view.x + k * step * view.scale
  const yOf = (k: number) => view.y + k * step * view.scale

  // Small marks in between.
  const small = gridStep(view.scale, 5) * view.scale
  const marks = [
    ...multiplesInView(view.x, view, size.width, small / view.scale).map(
      (k) => `M${view.x + k * small} ${thickness}v-3`
    ),
    ...multiplesInView(view.y, view, size.height, small / view.scale).map(
      (k) => `M${thickness} ${view.y + k * small}h-3`
    ),
  ]

  return (
    <g
      className="pointer-events-none"
      fontSize={9}
      fill={ink}
      stroke="none"
      aria-hidden
    >
      <path
        d={`M0 0H${size.width}V${thickness}H${thickness}V${size.height}H0Z`}
        fill="var(--canvas)"
      />
      <path
        d={[
          `M${size.width} ${thickness}.5H${thickness}.5V${size.height}`,
          ...marks,
          ...columns.map((k) => `M${xOf(k)} ${thickness}v-7`),
          ...rows.map((k) => `M${thickness} ${yOf(k)}h-7`),
        ].join("")}
        fill="none"
        stroke="var(--input)"
      />
      {columns
        .filter((k) => xOf(k) > 2 * thickness)
        .map((k) => (
          <text key={k} x={xOf(k)} y={10} textAnchor="middle">
            {k * step}
          </text>
        ))}
      {rows
        .filter((k) => yOf(k) > 2 * thickness)
        .map((k) => (
          <text
            key={k}
            transform={`translate(10 ${yOf(k)}) rotate(-90)`}
            textAnchor="middle"
          >
            {k * step}
          </text>
        ))}
      <text x={2} y={11}>
        mm
      </text>
    </g>
  )
}
