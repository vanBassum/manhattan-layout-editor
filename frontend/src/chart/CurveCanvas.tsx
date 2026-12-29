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
import { xOf } from "@/chart/ownX"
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
  /** No lines between them. */
  hasOnlyPoints?: boolean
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
  hasOnlyPoints = false,
  isDark,
  lit,
  taken,
}: Props) {
  const element = useRef<HTMLDivElement>(null)
  const plot = useRef<uPlot | null>(null)
  const drawn = useRef<Piece[]>([])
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
    const pieces = piecesOf(curves, x, isLog)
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
        mode: 2,
        series: [
          {},
          ...pieces.map(({ curve, xs }): uPlot.Series => {
            const { color, scale } = curves[curve] ?? { color: ink, scale: "x" }
            return {
              facets: [
                { scale: "x", auto: false },
                { scale, auto: false },
              ],
              stroke: color,
              width: 2,
              paths: hasOnlyPoints ? () => null : linear,
              points: {
                show: true,
                // On a line they have to stand out from it.
                size: hasOnlyPoints ? 4 : 6,
                fill: color,
                // A point without neighbours has no line to show it.
                filter: (_, __, show) =>
                  show === false
                    ? null
                    : hasPoints || xs.length === 1
                      ? xs.map((_, k) => k)
                      : [],
              },
            }
          }),
        ],
      },
      // Of mode 2, which the types of uPlot do not know: each series has its own x.
      [
        null,
        ...pieces.map(({ xs, ys }) => [xs, ys]),
      ] as unknown as uPlot.AlignedData,
      element.current!
    )
    show(own, latest.current.sight)
    light(own, pieces, curves, latest.current.lit)
    plot.current = own
    drawn.current = pieces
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
    hasOnlyPoints,
    isDark,
  ])

  // Only another shade: the curves stay where they are, so this is fast enough to follow the mouse.
  useEffect(() => {
    if (plot.current) {
      light(plot.current, drawn.current, curves, lit)
    }
  }, [curves, lit, taken])

  return <div ref={element} aria-hidden className="pointer-events-none" />
}

function light(
  plot: uPlot,
  pieces: Piece[],
  curves: ChartCurve[],
  lit: string | null
) {
  plot.series.slice(1).forEach((series, k) => {
    const curve = curves[pieces[k].curve]
    series.alpha = !curve || lit === null || groupOf(curve) === lit ? 1 : 0.15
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
    // Setting x always draws every curve again, also in mode 2 where a change of y alone would not.
  })

const linear = uPlot.paths.linear!()

/** A run of values of one curve, without a gap in it. */
interface Piece {
  curve: number
  xs: number[]
  ys: number[]
}

/**
 * Every curve in runs without a gap, in the order of its values: along a reading, x can go back. Where a logarithmic
 * axis has no place for a value, that is a gap too. There is always one, as uPlot needs a series to know its scale of x.
 */
function piecesOf(
  curves: ChartCurve[],
  x: ChartX,
  isLog: { x: boolean; y: string[] }
): Piece[] {
  const pieces: Piece[] = []
  curves.forEach((curve, k) => {
    const own = xOf(curve, x)
    const isLogY = isLog.y.includes(curve.scale)
    let piece: Piece | null = null
    curve.values.forEach((value, at) => {
      const along = own[at]
      const isThere =
        value !== null &&
        Number.isFinite(along) &&
        (!isLog.x || along > 0) &&
        (!isLogY || value > 0)
      if (!isThere) {
        piece = null
        return
      }
      if (!piece) {
        piece = { curve: k, xs: [], ys: [] }
        pieces.push(piece)
      }
      piece.xs.push(along)
      piece.ys.push(value)
    })
  })
  return pieces.length > 0 ? pieces : [{ curve: -1, xs: [], ys: [] }]
}
