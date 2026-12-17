import type { Range } from "@/chart/range"

/** The horizontal axis. Every curve has a value for each of its values, which go up. */
export interface ChartX {
  label: string
  unit: string
  values: number[]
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
  /** Null where there is nothing: then there is a gap in the curve. */
  values: (number | null)[]
  /** Where its values are in the table: curves with the same column differ in their row. */
  column: string
  columnColor: string
  row: string | null
  /** The places of its values where it is too high for something, from the first to the last of each. */
  warned?: [from: number, to: number][]
}

/** Curves with the same one light up together: those of the same row, or else a curve by itself. */
export const groupOf = ({ row, column }: ChartCurve) => row ?? column

/** Everything there is to see in a chart. */
export interface ChartData {
  x: ChartX
  /** The first two have an axis, on the left and on the right. */
  scales: ChartScale[]
  curves: ChartCurve[]
  marks: ChartMark[]
  callouts?: ChartCallout[]
}

/** Something to know about a value of x, or about all of them up to another one. */
export interface ChartMark {
  index: number
  to?: number
  text: string
  /** Nothing is wrong with the curves there. */
  isWarning?: boolean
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
}
