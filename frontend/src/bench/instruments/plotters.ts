import type { Schemas } from "@/api/client"
import { parseFormula, type Sample } from "@/bench/instruments/formula"
import type { Meter } from "@/bench/instruments/meters"
import { nextName, type Supply } from "@/bench/instruments/supplies"
import type { ChartData } from "@/chart/types"
import type { CircuitEdit } from "@/viewer/edits"

export type Plotter = Schemas["Plotter"]

/** The first is P1. What is along its axes is still to be chosen. */
export const newPlotter = (taken: string[]): Plotter => ({
  name: nextName(taken, "P"),
  x: "",
  y: "",
  isLogX: false,
  isLogY: false,
})

export const setPlotter = (plotter: Plotter): CircuitEdit => ({
  type: "set_plotter",
  ...plotter,
})

export const removePlotter = (name: string): CircuitEdit => ({
  type: "remove_plotter",
  name,
})

/** Something that an instrument reads, to put along an axis. */
export interface PlotReading {
  /** Such as "VCE.Current". */
  name: string
  unit: string
}

/** Everything that the instruments on the bench can read, also when nothing is measured. */
export const plotReadingsOf = (
  supplies: Supply[],
  meters: Meter[]
): PlotReading[] => [
  ...supplies.flatMap(({ name }) => [
    { name: `${name}.Voltage`, unit: "V" },
    { name: `${name}.Current`, unit: "A" },
    { name: `${name}.Power`, unit: "W" },
  ]),
  ...meters.map(({ name }) => ({ name: `${name}.Voltage`, unit: "V" })),
]

/** What the instruments read in a measurement, by the names of {@link plotReadingsOf}. */
export function sampleOf({
  supplies,
  meters,
}: Pick<Schemas["OperatingPointReadings"], "supplies" | "meters">): Sample {
  const sample: Sample = {}
  for (const { name, volts, amps, watts } of supplies) {
    sample[`${name}.Voltage`] = volts
    sample[`${name}.Current`] = amps
    sample[`${name}.Power`] = watts
  }
  for (const { name, volts } of meters) {
    if (volts !== null) sample[`${name}.Voltage`] = volts
  }
  return sample
}

/** The same plotter, when an instrument that it reads is called otherwise. */
export function withInstrumentRenamed(
  plotter: Plotter,
  from: string,
  to: string
): Plotter {
  const name = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const reading = new RegExp(
    `(?<![\\w.])${name}(?=\\.(Voltage|Current|Power)\\b)`,
    "g"
  )
  return {
    ...plotter,
    x: plotter.x.replace(reading, () => to),
    y: plotter.y.replace(reading, () => to),
  }
}

export interface Plot {
  /** Null while there is nothing to draw. */
  data: ChartData | null
  /** Why an axis cannot be used. */
  problems: string[]
  /** How many samples have no place in it: without a value, or 0 and below on a logarithmic axis. */
  leftOut: number
}

/** What a plotter has along X and Y in a sample. Null while an axis is not chosen, or cannot be read. */
export function axesOf(
  { x, y }: Plotter,
  readings: PlotReading[]
): {
  pointOf: ((sample: Sample) => { x: number; y: number }) | null
  problems: string[]
} {
  const names = readings.map(({ name }) => name)
  const problems: string[] = []
  const formulaOf = (axis: string, text: string) => {
    if (text === "") return null
    try {
      return parseFormula(text, names)
    } catch (problem) {
      problems.push(`${axis}: ${(problem as Error).message}`)
      return null
    }
  }
  const [across, up] = [formulaOf("X", x), formulaOf("Y", y)]
  return {
    pointOf:
      across && up ? (sample) => ({ x: across(sample), y: up(sample) }) : null,
    problems,
  }
}

/** The samples along the axes of a plotter. */
export function plotOf(
  plotter: Plotter,
  samples: Sample[],
  readings: PlotReading[],
  color: string
): Plot {
  const { x, y, isLogX, isLogY } = plotter
  const { pointOf, problems } = axesOf(plotter, readings)
  if (!pointOf) return { data: null, problems, leftOut: 0 }

  const fits = (value: number, isLog: boolean) =>
    Number.isFinite(value) && (!isLog || value > 0)
  const points = samples
    .map(pointOf)
    .filter((point) => fits(point.x, isLogX) && fits(point.y, isLogY))
  // A formula has no unit of its own.
  const unitOf = (text: string) =>
    readings.find(({ name }) => name === text)?.unit ?? ""
  return {
    problems,
    leftOut: samples.length - points.length,
    data:
      points.length === 0
        ? null
        : {
            x: {
              label: x,
              unit: unitOf(x),
              values: [...new Set(points.map((point) => point.x))].sort(
                (a, b) => a - b
              ),
            },
            scales: [{ id: "y", label: y, unit: unitOf(y) }],
            curves: [
              {
                id: "points",
                scale: "y",
                color,
                unit: unitOf(y),
                x: points.map((point) => point.x),
                values: points.map((point) => point.y),
                column: y,
                columnColor: color,
                row: null,
              },
            ],
            marks: [],
          },
  }
}
