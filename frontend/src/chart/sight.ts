import { isUsable, rangeOf, type Range } from "@/chart/range"
import type { ChartData, ChartStyle, ChartView } from "@/chart/types"

/** What is in sight of a chart: a range for every axis, and how that is spread. */
export interface Sight {
  x: Axis
  /** By the id of the scale. */
  y: Record<string, Axis>
}

export interface Axis {
  range: Range
  isLog: boolean
}

/** An axis with 0 or less on it cannot be logarithmic. */
export const canBeLogX = ({ x }: ChartData) => x.values[0] > 0

/** Without a view, or with one that is of no use, everything is in sight. */
export function sightOf(
  data: ChartData,
  view: ChartView,
  style: ChartStyle
): Sight {
  const { x, scales, curves } = data
  const isLogX = style.isLogX && canBeLogX(data)
  const all: Range = [x.values[0], x.values[x.values.length - 1]]
  const chosen = (
    range: Range | undefined,
    isLog: boolean,
    fitted: () => Range
  ): Axis => ({
    range: range && isUsable(range, isLog) ? range : fitted(),
    isLog,
  })
  return {
    x: chosen(view.x, isLogX, () =>
      x.range && !isLogX
        ? x.range
        : isUsable(all, isLogX)
          ? all
          : rangeOf(x.values, isLogX)
    ),
    y: Object.fromEntries(
      scales.map(({ id, range, isLinear, least }) => {
        const isLog = style.logScales.includes(id) && !isLinear
        return [
          id,
          chosen(view.y?.[id], isLog, () =>
            range && !isLog
              ? range
              : rangeOf(
                  curves
                    .filter(({ scale }) => scale === id)
                    .flatMap(({ values }) => values.filter((v) => v !== null)),
                  isLog,
                  least
                )
          ),
        ]
      })
    ),
  }
}
