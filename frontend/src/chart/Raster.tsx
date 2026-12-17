import { rasterLines, type PlotBox } from "@/chart/layout"
import type { ChartRaster } from "@/chart/types"

/** The smaller parts of a division. */
const parts = 5

interface Props extends ChartRaster {
  box: PlotBox
  plot: { width: number; height: number }
}

/** The divisions of an oscilloscope, under the curves. They stay where they are, whatever is in sight. */
export function Raster({ across, down, box, plot }: Props) {
  const { width, height } = plot
  const upright = (at: number) => `M${at.toFixed(1)} 0V${height}`
  const level = (at: number) => `M0 ${at.toFixed(1)}H${width}`
  const [columns, rows] = [
    rasterLines([0, width], across),
    rasterLines([0, height], down),
  ]
  const path = (lines: string[]) => lines.join("")
  return (
    <svg
      aria-hidden
      data-raster
      className="pointer-events-none absolute overflow-visible"
      style={{ left: box.left, top: box.top, width, height }}
    >
      <g className="stroke-border" strokeWidth={1}>
        <path
          d={path([
            ...rasterLines([0, width], across * parts).map(upright),
            ...rasterLines([0, height], down * parts).map(level),
          ])}
          className="stroke-muted-foreground/30"
          strokeDasharray="1 4"
        />
        <path d={path([...columns.map(upright), ...rows.map(level)])} />
      </g>
      <path
        d={path([upright(width / 2), level(height / 2)])}
        className="stroke-muted-foreground/50"
        strokeWidth={1}
      />
    </svg>
  )
}
