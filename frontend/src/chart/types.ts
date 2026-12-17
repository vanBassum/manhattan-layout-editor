import type { Range } from "@/chart/range"

/** The horizontal axis. Every curve has a value for each of its values, which go up. */
export interface ChartX {
  label: string
  unit: string
  values: number[]
  isLog: boolean
}

/** A vertical scale. Curves with the same one can be compared by how high they are. */
export interface ChartScale {
  id: string
  label: string
  unit: string
  /** When it belongs to one curve. */
  color?: string
  isLog: boolean
  /** Left out: so that every curve on it fits. */
  range?: Range
  /** The distance between two lines. Left out: what reads easily. */
  step?: number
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
  /** It steps back for the others. */
  isFaded?: boolean
}

/** Something to know about a value of x. */
export interface ChartMark {
  index: number
  text: string
}

/** What somebody looks at. What is left out is chosen so that everything is in sight. */
export interface ChartView {
  x?: Range
  /** By the id of the scale. */
  y?: Record<string, Range>
  /** Two values of x to compare. */
  cursors?: [number, number]
}
