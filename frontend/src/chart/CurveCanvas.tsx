import { useEffect, useRef } from "react"
import uPlot from "uplot"
import "uplot/dist/uPlot.min.css"

import { quantity } from "@/components/quantity"
import type { ChartCurve, ChartScale, ChartX } from "@/chart/types"
import type { Range } from "@/chart/range"
import { ticksOf, type PlotBox } from "@/chart/layout"

interface Props {
  x: ChartX
  scales: ChartScale[]
  curves: ChartCurve[]
  ranges: { x: Range; y: Record<string, Range> }
  width: number
  height: number
  box: PlotBox
  hasGrid: boolean
  hasPoints: boolean
  isDark: boolean
}

/** The curves and axes. This is the only place that knows about uPlot. */
export function CurveCanvas({
  x,
  scales,
  curves,
  ranges,
  width,
  height,
  box,
  hasGrid,
  hasPoints,
  isDark,
}: Props) {
  const element = useRef<HTMLDivElement>(null)
  const plot = useRef<uPlot | null>(null)
  const latest = useRef(ranges)

  // Before the next one: a new plot starts with these.
  useEffect(() => {
    latest.current = ranges
    if (plot.current) {
      show(plot.current, ranges)
    }
  }, [ranges])

  // Anything but the ranges makes a new one. That takes a few milliseconds, and leaves nothing to keep in step.
  useEffect(() => {
    const ink = isDark ? "#9aa3ad" : "#626b75"
    const line = isDark ? "#272b32" : "#e9ecf0"
    const axis = (
      scale: string,
      { label, unit, isLog, color, step }: Partial<ChartScale>,
      side: uPlot.Axis.Side,
      size: number
    ): uPlot.Axis => ({
      scale,
      side,
      size: size - labelSize,
      labelSize,
      label: hasPrefix(unit) || !unit ? label : `${label} (${unit})`,
      labelFont: "500 12px Inter Variable, sans-serif",
      font: "11px Inter Variable, sans-serif",
      stroke: color ?? ink,
      // Only the first has lines: those of two scales do not meet.
      grid: { show: hasGrid && side !== 1, stroke: line, width: 1 },
      ticks: { stroke: line, width: 1, size: 5 },
      border: { show: true, stroke: ink, width: 1 },
      splits: (_, __, from, to) =>
        ticksOf([from, to], isLog ?? false, side === 2 ? 10 : 8, step),
      values: (_, splits) => splits.map((value) => tickText(value, unit ?? "")),
    })
    const own = new uPlot(
      {
        width,
        height,
        padding: [box.top, scales.length > 1 ? 0 : box.right, 0, 0],
        legend: { show: false },
        cursor: { show: false },
        scales: {
          x: scaleOf(x.isLog),
          ...Object.fromEntries(
            scales.map((scale) => [scale.id, scaleOf(scale.isLog)])
          ),
        },
        axes: [
          axis("x", x, 2, box.bottom),
          ...scales
            .slice(0, 2)
            .map((scale, k) =>
              axis(
                scale.id,
                scale,
                k === 0 ? 3 : 1,
                k === 0 ? box.left : box.right
              )
            ),
        ],
        series: [
          {},
          ...curves.map(({ color, scale, isFaded, values }): uPlot.Series => ({
            scale,
            stroke: color,
            width: 2,
            alpha: isFaded ? 0.15 : 1,
            points: {
              show: true,
              size: 6,
              fill: color,
              // A point without neighbours has no line to show it.
              filter: (_, __, show) =>
                show === false
                  ? null
                  : values.flatMap((value, k) =>
                      value !== null &&
                      (hasPoints ||
                        (values[k - 1] == null && values[k + 1] == null))
                        ? [k]
                        : []
                    ),
            },
          })),
        ],
      },
      [
        x.values,
        ...curves.map(({ values, scale }) =>
          scales.find(({ id }) => id === scale)?.isLog
            ? values.map((value) =>
                value !== null && value > 0 ? value : null
              )
            : values
        ),
      ] as uPlot.AlignedData,
      element.current!
    )
    show(own, latest.current)
    plot.current = own
    return () => {
      own.destroy()
      plot.current = null
    }
  }, [x, scales, curves, width, height, box, hasGrid, hasPoints, isDark])

  return <div ref={element} aria-hidden className="pointer-events-none" />
}

const labelSize = 20

const scaleOf = (isLog: boolean): uPlot.Scale => ({
  time: false,
  auto: false,
  distr: isLog ? 3 : 1,
  range: (_, from, to) => [from, to],
})

const show = (plot: uPlot, { x, y }: Props["ranges"]) =>
  plot.batch(() => {
    plot.setScale("x", { min: x[0], max: x[1] })
    for (const [id, [min, max]] of Object.entries(y)) {
      plot.setScale(id, { min, max })
    }
  })

/** A percentage or a temperature is never written as "20 m%". */
const hasPrefix = (unit: string | undefined) =>
  unit !== undefined && ["V", "A", "W", "Ω", "Hz", "s"].includes(unit)

const tickText = (value: number, unit: string) =>
  hasPrefix(unit) ? quantity(value, unit) : `${Number(value.toPrecision(6))}`
