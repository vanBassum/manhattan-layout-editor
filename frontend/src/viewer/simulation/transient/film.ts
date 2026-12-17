import type { Schemas } from "@/api/client"
import type { MiniCurves } from "@/chart/MiniChart"
import { nearestIndex } from "@/chart/range"
import { quantity } from "@/components/quantity"
import type { DesignPart, WireStretch } from "@/viewer/design"
import type { Thing } from "@/viewer/simulation/readings"
import { readingOfPart } from "@/viewer/simulation/sweep/miniCurves"

export type Film = Schemas["TransientFilm"]
type FilmedReading = Schemas["FilmedReading"]
type DrawnItem = Schemas["DrawnItem"]

/** The frame that is the closest to a moment. */
export const frameAt = ({ seconds }: Film, at: number) =>
  nearestIndex(seconds, at, false)

/** Everything that was measured, as it is in one frame. */
export interface Frame {
  things: Thing[]
  stretches: WireStretch[]
  items: DrawnItem[]
}

export function frameOf(film: Film, frame: number): Frame {
  const values = new Map(
    film.readings.map(({ name, values }) => [name, values[frame]])
  )
  const ampsOn = (stretch: number) => film.currents[stretch]?.[frame] ?? 0
  return {
    things: film.things.map((thing) => ({
      ...thing,
      readings: thing.readings.map((reading) => ({
        ...reading,
        value: values.get(reading.name) ?? null,
      })),
    })),
    stretches: film.stretches.map((stretch, k) => ({
      ...stretch,
      volts: stretch.net === null ? null : (values.get(stretch.net) ?? null),
      amps: stretch.amps === null ? null : Math.abs(ampsOn(k)),
    })),
    items: film.drawing.items.flatMap((item) => {
      if (item.layer === "currents" && item.stretch !== null) {
        const amps = ampsOn(item.stretch)
        return item.type === "text"
          ? [{ ...item, text: quantity(Math.abs(amps), "A") }]
          : item.type !== "path" || amps >= film.leastAmps
            ? [item]
            : // It points the other way, or nothing to speak of runs there.
              amps <= -film.leastAmps
              ? [turned(item)]
              : []
      }
      if (item.type === "text" && item.layer === "voltages" && item.net) {
        return [{ ...item, text: quantity(values.get(item.net) ?? 0, "V") }]
      }
      if (item.type === "text" && item.layer === "powers" && item.part) {
        const watts = values.get(`P(${item.part})`) ?? 0
        return [{ ...item, text: quantity(watts, "W") }]
      }
      return [item]
    }),
  }
}

/** An arrow the other way around, in the same place: half a turn around its middle. */
function turned(arrow: Schemas["DrawnItemDrawnPath"]): DrawnItem {
  const [tail, head, otherTail] = arrow.lines[0]
  const middle = [0, 1].map(
    (axis) => ((tail[axis] + otherTail[axis]) / 2 + head[axis]) / 2
  )
  return {
    ...arrow,
    lines: arrow.lines.map((line) =>
      line.map((point) => point.map((at, axis) => 2 * middle[axis] - at))
    ),
  }
}

/** How far a reading goes in the part that is looked at, such as "−4.64 V to 5.08 V, mean 12 mV". */
export function extentOf(
  { readings }: Film,
  name: string
): { range: string; mean: string | null } | null {
  const reading = readings.find((each) => each.name === name)
  if (!reading || reading.min === null || reading.max === null) {
    return null
  }
  const { min, max, mean, unit } = reading
  return {
    range: `${quantity(min, unit)} to ${quantity(max, unit)}`,
    mean: mean === null ? null : quantity(mean, unit),
  }
}

/** What a part did around the moment, with a dot at the frame. */
export function filmOfPart(
  film: Film,
  { reference }: DesignPart,
  frame: number
): MiniCurves[] {
  const name = readingOfPart(
    film.readings.flatMap(({ name, shape }) => (shape ? [name] : [])),
    reference
  )
  return curvesOf(film, [name], frame)
}

/** The voltage on a stretch of wire, and its current when a reading is the same current. */
export const filmOfWire = (
  film: Film,
  { net, currentReading }: WireStretch,
  frame: number
): MiniCurves[] => curvesOf(film, [net, currentReading], frame)

const curvesOf = (
  film: Film,
  names: (string | null | undefined)[],
  frame: number
): MiniCurves[] =>
  names.flatMap((name) =>
    film.readings
      .filter((reading) => reading.name === name && reading.shape !== null)
      .map((reading) => curveOf(reading, film.seconds[frame], frame))
  )

/** The frame gets a point of its own: the picture has others. */
function curveOf(
  { name, unit, shape, values: ofFrames }: FilmedReading,
  at: number,
  frame: number
): MiniCurves {
  const seconds = [...shape!.seconds]
  const values = [...shape!.values]
  const after = seconds.findIndex((time) => time >= at)
  const index = after < 0 ? seconds.length : after
  if (seconds[index] !== at) {
    seconds.splice(index, 0, at)
    values.splice(index, 0, ofFrames[frame])
  }
  return {
    name,
    unit,
    x: { name: "Time", unit: "s", values: seconds },
    curves: [values],
    point: { curve: 0, index },
  }
}
