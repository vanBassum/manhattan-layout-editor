import { useEffect, useRef } from "react"
import uPlot from "uplot"
import "uplot/dist/uPlot.min.css"

import {
  groupOf,
  type ChartCurve,
  type ChartRaster,
  type ChartScale,
  type ChartX,
} from "@/chart/types"
import { placesIn, xOf } from "@/chart/ownX"
import type { Sight } from "@/chart/sight"
import { axisTitle, tickText, xTickText } from "@/chart/ticks"
import {
  minorTicksOf,
  rasterLines,
  ticksOf,
  type PlotBox,
} from "@/chart/layout"
import { hasRoom, type PlacedLimits } from "@/chart/limitPlaces"

interface Props {
  x: ChartX
  scales: ChartScale[]
  curves: ChartCurve[]
  sight: Sight
  width: number
  height: number
  box: PlotBox
  /** When something else draws the lines: only the values are written, at each of its divisions. */
  raster: ChartRaster | undefined
  hasGrid: boolean
  hasPoints: boolean
  isDark: boolean
  /** The group of curves that stands out. Null: all of them. */
  lit: string | null
  /** Where something else is written along the horizontal axis, in pixels from its start. */
  taken: PlacedLimits["said"]
}

/** The curves and axes. This is the only place that knows about uPlot. */
export function CurveCanvas({
  x,
  scales,
  curves,
  sight,
  width,
  height,
  box,
  raster,
  hasGrid,
  hasPoints,
  isDark,
  lit,
  taken,
}: Props) {
  const element = useRef<HTMLDivElement>(null)
  const plot = useRef<uPlot | null>(null)
  const latest = useRef({ sight, lit, taken })

  // Another one is needed when an axis becomes logarithmic, and not when its range changes.
  const logs = JSON.stringify({
    x: sight.x.isLog,
    y: scales.filter(({ id }) => sight.y[id].isLog).map(({ id }) => id),
  })

  // Before the next one: a new plot starts with these.
  useEffect(() => {
    latest.current = { sight, lit, taken }
  }, [sight, lit, taken])
  useEffect(() => {
    if (plot.current) {
      show(plot.current, sight)
    }
  }, [sight])

  // Anything but the sight makes a new one. That takes a few milliseconds, and leaves nothing to keep in step.
  useEffect(() => {
    const isLog = JSON.parse(logs) as { x: boolean; y: string[] }
    const hasLines = hasGrid && !raster
    const ink = isDark ? "#9aa3ad" : "#626b75"
    const line = isDark ? "#272b32" : "#e9ecf0"
    const faintLine = isDark ? "#1f2328" : "#f3f5f7"
    const axis = (
      scale: string,
      {
        label,
        unit,
        color,
        step,
      }: Pick<ChartScale, "label" | "unit" | "color" | "step">,
      isLog: boolean,
      side: uPlot.Axis.Side,
      size: number
    ): uPlot.Axis => ({
      scale,
      side,
      size: size - labelSize,
      labelSize,
      label: axisTitle({ label, unit }),
      labelFont: "500 12px Inter Variable, sans-serif",
      font: "11px Inter Variable, sans-serif",
      stroke: color ?? ink,
      // Only the first has lines: those of two scales do not meet.
      grid: { show: hasLines && side !== 1, stroke: line, width: 1 },
      ticks: { stroke: line, width: 1, size: 5 },
      border: { show: true, stroke: ink, width: 1 },
      splits: (_, __, from, to) =>
        raster
          ? rasterLines([from, to], side === 2 ? raster.across : raster.down)
          : ticksOf([from, to], isLog, side === 2 ? 10 : 8, step),
      // uPlot leaves out what is not a power of ten on a logarithmic axis. Which lines there are is up to us.
      filter: (_, splits) => splits,
      values: (plot, splits) =>
        splits.map((value, k) => {
          const text = side === 2 ? xTickText(x, value) : tickText(value, unit)
          if (side === 2 && raster && k % 2 === 0 && isNarrow(raster)) {
            return ""
          }
          return side !== 2 ||
            hasRoom(text, plot.valToPos(value, scale), latest.current.taken)
            ? text
            : ""
        }),
    })
    // Of a curve with values of x of its own, the others have nothing there. That is no gap: the line goes on.
    const places = curves.map((curve) => placesIn(x.values, xOf(curve, x)))
    const spread = (values: (number | null)[], k: number) => {
      if (!curves[k].x) {
        return values
      }
      const all = new Array<number | null | undefined>(x.values.length)
      places[k].forEach((place, at) => (all[place] = values[at]))
      return all
    }
    /** Whether the values of all divisions do not fit beside each other. The one in the middle always stays. */
    const isNarrow = ({ across }: ChartRaster) =>
      (width - box.left - box.right) / across < 56
    const own = new uPlot(
      {
        width,
        height,
        padding: [box.top, scales.length > 1 ? 0 : box.right, 0, 0],
        legend: { show: false },
        cursor: { show: false },
        scales: {
          x: scaleOf(isLog.x),
          ...Object.fromEntries(
            scales.map(({ id }) => [id, scaleOf(isLog.y.includes(id))])
          ),
        },
        axes: [
          // Under the others: only lines, that take no room.
          {
            scale: "x",
            side: 2,
            size: 0,
            grid: { show: hasLines, stroke: faintLine, width: 1 },
            ticks: { show: false },
            splits: (_, __, from, to) => minorTicksOf([from, to], isLog.x),
            values: (_, splits) => splits.map(() => ""),
            filter: (_, splits) => splits,
          },
          axis("x", x, isLog.x, 2, box.bottom),
          ...scales
            .slice(0, 2)
            .map((scale, k) =>
              axis(
                scale.id,
                scale,
                isLog.y.includes(scale.id),
                k === 0 ? 3 : 1,
                k === 0 ? box.left : box.right
              )
            ),
        ],
        series: [
          {},
          ...curves.map(({ color, scale, values }, curve): uPlot.Series => ({
            scale,
            stroke: color,
            width: 2,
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
                        ? [places[curve][k]]
                        : []
                    ),
            },
          })),
        ],
      },
      [
        x.values,
        ...curves.map(({ values, scale }, k) =>
          spread(
            isLog.y.includes(scale)
              ? values.map((value) =>
                  value !== null && value > 0 ? value : null
                )
              : values,
            k
          )
        ),
      ] as uPlot.AlignedData,
      element.current!
    )
    show(own, latest.current.sight)
    light(own, curves, latest.current.lit)
    plot.current = own
    return () => {
      own.destroy()
      plot.current = null
    }
  }, [
    logs,
    x,
    scales,
    curves,
    width,
    height,
    box,
    raster,
    hasGrid,
    hasPoints,
    isDark,
  ])

  // Only another shade: the curves stay where they are, so this is fast enough to follow the mouse.
  useEffect(() => {
    if (plot.current) {
      light(plot.current, curves, lit)
    }
  }, [curves, lit, taken])

  return <div ref={element} aria-hidden className="pointer-events-none" />
}

function light(plot: uPlot, curves: ChartCurve[], lit: string | null) {
  curves.forEach((curve, k) => {
    plot.series[k + 1].alpha = lit === null || groupOf(curve) === lit ? 1 : 0.15
  })
  // With the axes, as what is written along those changes too.
  plot.redraw(false, true)
}

const labelSize = 20

const scaleOf = (isLog: boolean): uPlot.Scale => ({
  time: false,
  auto: false,
  distr: isLog ? 3 : 1,
  range: (_, from, to) => [from, to],
})

const show = (plot: uPlot, { x, y }: Sight) =>
  plot.batch(() => {
    plot.setScale("x", { min: x.range[0], max: x.range[1] })
    for (const [id, { range }] of Object.entries(y)) {
      plot.setScale(id, { min: range[0], max: range[1] })
    }
  })
