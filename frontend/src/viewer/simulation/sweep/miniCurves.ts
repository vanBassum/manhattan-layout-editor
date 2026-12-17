import type { MiniCurves } from "@/chart/MiniChart"
import type { DesignPart, WireStretch } from "@/viewer/design"
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"

/** A point of a result, by its places in the values of both parameters. */
export interface PickedPoint {
  x: number
  trace: number
}

/** What says the most about a part: the first of these that it has. */
const readingsOfPart = (reference: string) => [
  `Ic(${reference})`,
  `I(${reference})`,
  `V(${reference})`,
]

/** What a part did over the whole sweep. Null when nothing of it was measured. */
export function curvesOfPart(
  result: SweepResult,
  { reference }: DesignPart,
  point: PickedPoint | null
): MiniCurves[] {
  const name = readingsOfPart(reference).find((reading) =>
    result.columns.some((column) => column.name === reading)
  )
  // Half a trimmer has its pins in its name.
  const half = result.columns.find((column) =>
    column.name.startsWith(`I(${reference}.`)
  )?.name
  return [name ?? half].flatMap((reading) =>
    reading ? curvesOf(result, reading, point) : []
  )
}

/** The voltage on a stretch of wire over the whole sweep, and its current when a reading is the same current. */
export const curvesOfWire = (
  result: SweepResult,
  { net, currentReading }: WireStretch,
  point: PickedPoint | null
): MiniCurves[] =>
  [net, currentReading].flatMap((reading) =>
    reading ? curvesOf(result, reading, point) : []
  )

function curvesOf(
  { x, traces, columns }: SweepResult,
  reading: string,
  point: PickedPoint | null
): MiniCurves[] {
  const column = columns.find(({ name }) => name === reading)
  if (!column) {
    return []
  }
  // Which way a current goes is in the schematic. Here it is about how large it is.
  const isCurrent = column.unit === "A"
  const values = column.values.map((value) =>
    value !== null && isCurrent ? Math.abs(value) : value
  )
  const length = x.values.length
  return [
    {
      name: isCurrent ? `|${reading}|` : reading,
      unit: column.unit,
      x,
      curves: (traces?.values ?? [null]).map((_, k) =>
        values.slice(k * length, (k + 1) * length)
      ),
      point: point && { curve: point.trace, index: point.x },
    },
  ]
}
