import type { Schemas } from "@/api/client"
import { environmentTemperature } from "@/bench/instruments/environment"
import { suggestionsOf, type Formulas } from "@/bench/instruments/formulas"
import {
  parse,
  withInstrumentRenamedIn,
  type Named,
  type Sample,
} from "@/bench/instruments/formula"
import { nextName } from "@/bench/instruments/instruments"
import { nameOf } from "@/bench/instruments/units"
import { unitOfSweeper, valueNameOf } from "@/bench/instruments/sweepers"
import type { BenchSetup } from "@/bench/useMeasurement"
import type { ChartData } from "@/chart/types"
import { quantity } from "@/components/quantity"
import type { CircuitEdit } from "@/drafts/edits"

export type Plotter = Schemas["Plotter"]

/** The first is P1. What is along its axes is still to be chosen. */
export const newPlotter = (taken: string[]): Plotter => ({
  name: nextName(taken, "P"),
  x: "",
  y: "",
  isLogX: false,
  isLogY: false,
  series: "",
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
export type PlotReading = Named

/** Everything that the instruments on the bench can read, also when nothing is measured. */
export const plotReadingsOf = ({
  supplies,
  meters,
  environment,
  sweepers,
}: Pick<
  BenchSetup,
  "supplies" | "meters" | "environment" | "sweepers"
>): PlotReading[] => [
  ...supplies.flatMap(({ name }) => [
    { name: `${name}.Voltage`, unit: "V" },
    { name: `${name}.Current`, unit: "A" },
    { name: `${name}.Power`, unit: "W" },
  ]),
  ...meters.map(({ name }) => ({ name: `${name}.Voltage`, unit: "V" })),
  ...(environment ? [environmentTemperature] : []),
  ...sweepers.map((sweeper) => ({
    name: valueNameOf(sweeper.name),
    unit: unitOfSweeper(sweeper),
  })),
]

/**
 * What the instruments read in a measurement, by the names of {@link plotReadingsOf}.
 * @param swept Where the sweepers were, by those names: the measurement does not know them.
 */
export function sampleOf(
  {
    supplies,
    meters,
  }: Pick<Schemas["OperatingPointReadings"], "supplies" | "meters">,
  celsius: number,
  swept: Sample
): Sample {
  const sample: Sample = {
    ...swept,
    [environmentTemperature.name]: celsius,
  }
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
  return {
    ...plotter,
    x: withInstrumentRenamedIn(plotter.x, from, to),
    y: withInstrumentRenamedIn(plotter.y, from, to),
    series: withInstrumentRenamedIn(plotter.series, from, to),
  }
}

export interface Plot {
  /** Null while there is nothing to draw. */
  data: ChartData | null
  /** Why an axis cannot be used. */
  problems: string[]
  /** How many samples have no place in it: without a value, or 0 and below on a logarithmic axis. */
  leftOut: number
  /** In the order in which they were first measured. Empty when the points are not told apart. */
  series: { name: string; color: string }[]
}

/** What a plotter makes of a sample. */
export interface Point {
  x: number
  y: number
  /** How its value is written, which is what makes it a series. Empty when the points are not told apart. */
  series: string
}

/**
 * A measured value is never twice exactly the same, so what is the same in five digits is one series.
 */
const seriesName = (value: number, unit: string) => quantity(value, unit, 5)

/** The point of a plotter in a sample. Null while an axis is not chosen, or when something cannot be read. */
export function axesOf(
  { x, y, series }: Plotter,
  readings: PlotReading[]
): {
  /** Gives null where one of its values is not there. */
  pointOf: ((sample: Sample) => Point | null) | null
  problems: string[]
} {
  const problems: string[] = []
  const formulaOf = (axis: string, text: string) => {
    if (text === "") return null
    try {
      return parse(text, readings, "reading").valueOf
    } catch (problem) {
      problems.push(`${axis}: ${(problem as Error).message}`)
      return null
    }
  }
  const [across, up] = [formulaOf("X", x), formulaOf("Y", y)]
  const apart = formulaOf("Series", series)
  if (!across || !up || problems.length > 0) return { pointOf: null, problems }

  const unit = unitOf(series, readings)
  return {
    pointOf: (sample) => {
      const [x, y, of] = [across(sample), up(sample), apart ? apart(sample) : 0]
      return [x, y, of].every(Number.isFinite)
        ? { x, y, series: apart ? seriesName(of, unit) : "" }
        : null
    },
    problems,
  }
}

/** What a plotter field has to know: every reading, and what a formula gave when it was last measured. */
export const plotFormulasOf = (
  readings: PlotReading[],
  last: Sample | undefined
): Formulas => ({
  names: suggestionsOf(
    readings.map(({ name, unit }) => ({
      name,
      detail: last && name in last ? quantity(last[name], unit) : unit,
    }))
  ),
  workOut: (text) => {
    try {
      const { valueOf, unit } = parse(text, readings, "reading")
      const value = last ? valueOf(last) : NaN
      return {
        value: Number.isFinite(value) ? value : null,
        unit: nameOf(unit),
        problem: null,
      }
    } catch (problem) {
      return { value: null, unit: "", problem: (problem as Error).message }
    }
  },
})

/** The unit of what a formula gives, such as Ω for volts by amperes. Empty when it has none, or is no formula. */
function unitOf(text: string, readings: PlotReading[]): string {
  try {
    return nameOf(parse(text, readings, "reading").unit)
  } catch {
    return ""
  }
}

/**
 * The samples along the axes of a plotter.
 * @param colorOf The colour of the first series, the second and so on.
 */
export function plotOf(
  plotter: Plotter,
  samples: Sample[],
  readings: PlotReading[],
  colorOf: (series: number) => string
): Plot {
  const { x, y, isLogX, isLogY } = plotter
  const { pointOf, problems } = axesOf(plotter, readings)
  if (!pointOf) return { data: null, problems, leftOut: 0, series: [] }

  const points = samples
    .map(pointOf)
    .filter((point) => point !== null)
    .filter(({ x, y }) => (!isLogX || x > 0) && (!isLogY || y > 0))
  const names = [...new Set(points.map(({ series }) => series))]
  const unit = unitOf(y, readings)
  return {
    problems,
    leftOut: samples.length - points.length,
    series:
      plotter.series === ""
        ? []
        : names.map((name, k) => ({ name, color: colorOf(k) })),
    data:
      points.length === 0
        ? null
        : {
            x: {
              label: x,
              unit: unitOf(x, readings),
              values: [...new Set(points.map((point) => point.x))].sort(
                (a, b) => a - b
              ),
            },
            scales: [{ id: "y", label: y, unit }],
            curves: names.map((name, k) => {
              const own = points.filter(({ series }) => series === name)
              return {
                id: `points ${name}`,
                scale: "y",
                color: colorOf(k),
                unit,
                x: own.map((point) => point.x),
                values: own.map((point) => point.y),
                column: y,
                columnColor: colorOf(0),
                row: name === "" ? null : name,
              }
            }),
            marks: [],
          },
  }
}
