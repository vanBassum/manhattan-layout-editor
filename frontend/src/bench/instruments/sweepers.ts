import type { Schemas } from "@/api/client"
import { withInstrumentRenamedIn } from "@/bench/instruments/formula"
import { nextName } from "@/bench/instruments/instruments"
import { oneStep } from "@/components/quantity"
import { seriesOf, type SeriesId } from "@/components/series"
import type { CircuitEdit } from "@/drafts/edits"

export type Sweeper = Schemas["Sweeper"]
export type SweepQuantity = Schemas["SweepQuantity"]

/** What the value of a sweeper can be, with the range to start with, as volts, amperes and degrees are nothing alike. */
export const sweepQuantities: {
  id: SweepQuantity
  name: string
  unit: string
  range: { start: number; end: number }
}[] = [
  {
    id: "voltage",
    name: "Voltage",
    unit: "V",
    range: { start: 0, end: 5 },
  },
  {
    id: "current",
    name: "Current",
    unit: "A",
    range: { start: 1e-6, end: 1e-3 },
  },
  {
    id: "temperature",
    name: "Temperature",
    unit: "°C",
    range: { start: 0, end: 100 },
  },
  { id: "number", name: "Number", unit: "", range: { start: 0, end: 1 } },
]

export const unitOfSweeper = ({
  quantity = "number",
}: Pick<Sweeper, "quantity">) =>
  sweepQuantities.find(({ id }) => id === quantity)!.unit

/** What a formula calls the value of a sweeper, such as "S1.Value". */
export const valueNameOf = (sweeper: string) => `${sweeper}.Value`

/** The first is S1. */
export const newSweeper = (taken: string[]): Sweeper => ({
  name: nextName(taken, "S"),
  quantity: "voltage",
  ...sweepQuantities[0].range,
  points: 21,
  isLog: false,
  series: null,
  startFormula: "",
  endFormula: "",
  pointsFormula: "",
})

/** The same sweeper, when an instrument that its formulas name is called otherwise. */
export const withFormulasRenamed = (
  sweeper: Sweeper,
  from: string,
  to: string
): Sweeper => ({
  ...sweeper,
  startFormula: withInstrumentRenamedIn(sweeper.startFormula, from, to),
  endFormula: withInstrumentRenamedIn(sweeper.endFormula, from, to),
  pointsFormula: withInstrumentRenamedIn(sweeper.pointsFormula, from, to),
})

/** The sweeper with a value in another unit, and so with another range: the old one means nothing there. */
export const ofQuantity = (
  sweeper: Sweeper,
  quantity: SweepQuantity
): Sweeper => ({
  ...sweeper,
  quantity,
  ...sweepQuantities.find(({ id }) => id === quantity)!.range,
  startFormula: "",
  endFormula: "",
})

export const setSweeper = (sweeper: Sweeper): CircuitEdit => ({
  type: "set_sweeper",
  ...sweeper,
})

export const removeSweeper = (name: string): CircuitEdit => ({
  type: "remove_sweeper",
  name,
})

/** How far a sweep is. */
export interface SweepProgress {
  /** The steps that are measured. */
  done: number
  /** Null until it is known. */
  total: number | null
}

export const maxPoints = 1000

/** The backend goes no further. */
const largest = 1e28
const smallest = 1e-20

/** The backend takes no other number of points. */
export const isPointCount = (count: number) =>
  Number.isInteger(count) && count >= 2 && count <= maxPoints

/** Why it cannot go through its range. Null when it can. It says what the backend would. */
export function problemOf(sweeper: Sweeper): string | null {
  const { start, end, isLog, series } = sweeper
  const name = series ? seriesOf(series).name : "Log"
  if (isLog || series) {
    if (start <= 0 || end <= 0)
      return `${name} needs a start and an end above 0.`
    if (start < smallest || end < smallest) {
      return "The start or the end is too close to 0."
    }
  }
  if (Math.abs(start) > largest || Math.abs(end) > largest) {
    return "The start or the end is too large."
  }
  if (start === end) return "The start and the end are the same."
  if (!series) return null
  const count = valuesOf(sweeper).length
  if (count === 0) return `${name} has nothing between the start and the end.`
  if (count === 1) {
    return `${name} has only one value between the start and the end.`
  }
  return count > maxPoints ? `More than ${maxPoints} points.` : null
}

/** Without what a computer adds to a decimal, as in 0.30000000000000004. */
const rounded = (value: number) => Number(value.toPrecision(12))

/** The values of a series from the start to the end, up or down. The start and the end only when they are in it. */
function alongSeries(id: SeriesId, start: number, end: number): number[] {
  const { stops } = seriesOf(id)
  const direction = end >= start ? 1 : -1
  const isStop = oneStep(oneStep(start, -1, stops), 1, stops) === start
  const values = []
  for (
    let value = isStop ? start : oneStep(start, direction, stops);
    direction * (end - value) >= 0;
    value = oneStep(value, direction, stops)
  ) {
    values.push(value)
  }
  return values
}

/** Every value it has, from the start to the end. */
export function valuesOf(sweeper: Sweeper): number[] {
  const { start, end, points, isLog, series } = sweeper
  if (series) return alongSeries(series, rounded(start), rounded(end))
  return Array.from({ length: points }, (_, k) => {
    const part = k / (points - 1)
    const value = isLog
      ? start * (end / start) ** part
      : start + (end - start) * part
    return rounded(value)
  })
}
