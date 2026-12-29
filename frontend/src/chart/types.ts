import type { Range } from "@/chart/range"
import type { Help } from "@/components/HelpHint"

/** The horizontal axis. Every curve has a value for each of its values, which go up, or has values of x of its own. */
export interface ChartX {
  label: string
  unit: string
  values: number[]
  /** What is in sight as long as nobody chose. Left out: from the first value to the last. Not for a logarithmic axis. */
  range?: Range
  /** The value that is called 0: the others are said from there, with their sign. Left out: they are said as they are. */
  zero?: number
}

/** A vertical scale. Curves with the same one can be compared by how high they are. */
export interface ChartScale {
  id: string
  label: string
  unit: string
  /** When it belongs to one curve. */
  color?: string
  /** Left out: so that every curve on it fits. Not for a logarithmic axis. */
  range?: Range
  /** The distance between two lines. Left out: what reads easily. With more, the first that gives few enough lines. */
  step?: number | number[]
  /** When it cannot be logarithmic, as it already is or as it goes through 0. */
  isLinear?: boolean
  /** Curves that differ less than this are flat, and do not fill the height. */
  least?: number
}

export interface ChartCurve {
  id: string
  scale: string
  /** Anything that CSS takes for a colour. */
  color: string
  unit: string
  /** Where it has values, when that is not the same for every curve. They go up, and the axis has all of them too. */
  x?: number[]
  /** Null where there is nothing: then there is a gap in the curve. */
  values: (number | null)[]
  /** Points with a name of their own, going up. The mouse jumps to one that is close. */
  names?: { index: number; text: string }[]
  /** Where its values are in the table: curves with the same column differ in their row. */
  column: string
  columnColor: string
  row: string | null
}

/** Curves with the same one light up together: those of the same row, or else a curve by itself. */
export const groupOf = ({ row, column }: ChartCurve) => row ?? column

/** Everything there is to see in a chart. */
export interface ChartData {
  x: ChartX
  /** The first two have an axis, on the left and on the right. */
  scales: ChartScale[]
  curves: ChartCurve[]
  /**
   * As on an oscilloscope: so many divisions of the same size, whatever is in sight. Every scale needs a range, and what
   * sets those is outside the chart. Left out: lines where they read easily, and every axis can be set in the chart.
   */
  raster?: ChartRaster
  marks: ChartMark[]
  limits?: ChartLimit[]
  callouts?: ChartCallout[]
  /** Whether all of those say their name, however many there are. */
  hasCalloutNames?: boolean
  /** Many small ones instead of a few that stand out. */
  areCalloutsSmall?: boolean
  /** Under this nothing is known, so what is drawn there means nothing. */
  floor?: { scale: string; value: number; name: string; help: Help }
}

export interface ChartRaster {
  across: number
  down: number
}

/** Something to know about a value of x. */
export interface ChartMark {
  index: number
  text: string
}

/** Values of x after each other where something gets more than it can take. Nothing is wrong with the curves there. */
export interface ChartLimit {
  /** What it is too much for. The same in every row. */
  name: string
  unit: string
  /** Of the curves that it goes with. Null: there are no rows. */
  row: string | null
  from: number
  to: number
  /** The values of x that it counts in, when those are not the ones of the axis. */
  x?: number[]
  /** For every value of x from the first to the last. */
  uses: { actual: number; allowed: number }[]
  /** All of it in a sentence. */
  about: string
}

/** A place on a curve that has a name, also between two of its values. Without x it is a level that goes all along. */
export interface ChartCallout {
  /** The id of the curve. */
  curve: string
  x?: number
  y: number
  text: string
}

/** A point of a curve. */
export interface ChartPoint {
  /** The id of the curve. */
  curve: string
  /** In the values of the curve. */
  index: number
}

/** What somebody looks at. What is left out is chosen so that everything is in sight. */
export interface ChartView {
  x?: Range
  /** By the id of the scale. */
  y?: Record<string, Range>
  /** Two values of x to compare. */
  cursors?: [number, number]
}

/** How a chart is drawn. This stays when it gets other curves. */
export interface ChartStyle {
  isLogX: boolean
  /** The ids of the scales on which every factor of ten is as long as the next. */
  logScales: string[]
  hasGrid: boolean
  /** A dot on every value. */
  hasPoints: boolean
  /** No lines between the values: for points that are not measured in the order of a curve. */
  hasOnlyPoints?: boolean
}
