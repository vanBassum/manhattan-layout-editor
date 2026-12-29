import type { Schemas } from "@/api/client"
import {
  environmentTemperature,
  setEnvironment,
} from "@/bench/instruments/environment"
import {
  modeOf,
  nextName,
  setSupply,
  type Supply,
} from "@/bench/instruments/supplies"
import { oneStep } from "@/components/quantity"
import { seriesOf, type SeriesId } from "@/components/series"
import type { CircuitEdit } from "@/viewer/edits"

export type Sweeper = Schemas["Sweeper"]

/** The first is S1. What it changes is still to be chosen. */
export const newSweeper = (taken: string[]): Sweeper => ({
  name: nextName(taken, "S"),
  target: "",
  start: 0,
  end: 1,
  points: 21,
  isLog: false,
  series: null,
})

export const setSweeper = (sweeper: Sweeper): CircuitEdit => ({
  type: "set_sweeper",
  ...sweeper,
})

export const removeSweeper = (name: string): CircuitEdit => ({
  type: "remove_sweeper",
  name,
})

const maxPoints = 1000

/** The backend takes no other number of points. */
export const isPointCount = (count: number) =>
  Number.isInteger(count) && count >= 2 && count <= maxPoints

/** A setting that a sweeper can change. */
export interface Target {
  /** Such as "IB.Current". */
  name: string
  unit: string
  /** The edit that gives it a value. */
  set: (value: number) => CircuitEdit
}

/** The setting of a source that can be swept: what it keeps. */
export const targetOfSupply = (supply: Supply): string =>
  `${supply.name}.${modeOf(supply.kind).name}`

/** Everything on the bench that can be swept. */
export const targetsOf = (
  supplies: Supply[],
  hasEnvironment: boolean
): Target[] => [
  ...supplies.map((supply) => ({
    name: targetOfSupply(supply),
    unit: modeOf(supply.kind).unit,
    set: (value: number) => setSupply({ ...supply, value, formula: "" }),
  })),
  ...(hasEnvironment
    ? [
        {
          ...environmentTemperature,
          set: (value: number) => setEnvironment(value),
        },
      ]
    : []),
]

/** The range to start with, as volts, amperes and degrees are nothing alike. */
const rangeOf: Record<string, { start: number; end: number }> = {
  V: { start: 0, end: 5 },
  A: { start: 1e-6, end: 1e-3 },
  "°C": { start: 0, end: 100 },
}

/** The sweeper on another target. Its range stays when that is in the same unit. */
export function onTarget(
  sweeper: Sweeper,
  name: string,
  targets: Target[]
): Sweeper {
  const unitOf = (name: string) =>
    targets.find((target) => target.name === name)?.unit
  const unit = unitOf(name)
  return {
    ...sweeper,
    target: name,
    ...(unit && unit !== unitOf(sweeper.target) ? rangeOf[unit] : {}),
  }
}

/** Why it cannot run. Null when it can. */
export function problemOf(sweeper: Sweeper, targets: Target[]): string | null {
  const { target, start, end, isLog, series } = sweeper
  if (target === "") return "Choose a target."
  if (!targets.some(({ name }) => name === target)) {
    return `There is no ${target} to set.`
  }
  if ((isLog || series) && (start <= 0 || end <= 0)) {
    return `${series ? seriesOf(series).name : "Log"} needs a start and an end above 0.`
  }
  if (!series) return null
  const count = valuesOf(sweeper).length
  return count === 0
    ? `${seriesOf(series).name} has nothing between the start and the end.`
    : count > maxPoints
      ? `More than ${maxPoints} points.`
      : null
}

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

/** Every value it sets, from the start to the end. */
export function valuesOf(sweeper: Sweeper): number[] {
  const { start, end, points, isLog, series } = sweeper
  if (series) return alongSeries(series, start, end)
  return Array.from({ length: points }, (_, k) => {
    const part = k / (points - 1)
    const value = isLog
      ? start * (end / start) ** part
      : start + (end - start) * part
    return Number(value.toPrecision(12))
  })
}

/** The same sweeper, when the instrument that it changes is called otherwise. */
export function withTargetRenamed(
  sweeper: Sweeper,
  from: string,
  to: string
): Sweeper {
  const setting = ["Voltage", "Current"].find(
    (setting) => sweeper.target === `${from}.${setting}`
  )
  return setting ? { ...sweeper, target: `${to}.${setting}` } : sweeper
}
