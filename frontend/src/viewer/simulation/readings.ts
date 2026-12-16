import type { Schemas } from "@/api/client"
import type { Selected } from "@/viewer/selection"
import { quantity } from "@/viewer/simulation/quantity"

export type Readings = Schemas["OperatingPointReadings"]

/** A name with what was measured of it. */
type Fact = [name: string, text: string]

/** Everything that was measured of what is selected. */
export function readingsOf(
  readings: Readings,
  { part, net }: Selected
): Fact[] {
  if (part === null) {
    const source = readings.sources.find((reading) => reading.net === net)
    if (source) {
      return factsOf(source)
    }
    const reading = readings.nets.find((r) => r.net === net)
    return reading ? [["Voltage", quantity(reading.volts, "V")]] : []
  }

  const name = part.reference
  const transistor = readings.transistors.find((r) => r.reference === name)
  if (transistor) {
    return [
      ["State", transistor.state],
      ["Ic", quantity(transistor.collectorAmps, "A")],
      ["Ib", quantity(transistor.baseAmps, "A")],
      ["Vce", quantity(transistor.collectorEmitterVolts, "V")],
      ["Vbe", quantity(transistor.baseEmitterVolts, "V")],
      ["Power", quantity(transistor.watts, "W")],
    ]
  }
  const other =
    readings.diodes.find((r) => r.reference === name) ??
    readings.currentSources.find((r) => r.reference === name) ??
    readings.resistors.find((r) => r.name === name)
  if (other) {
    return factsOf(other)
  }
  const halvesOfTrimmer = readings.resistors.filter((r) =>
    r.name.startsWith(`${name}.`)
  )
  return halvesOfTrimmer.map((half) => [
    `Pin ${half.name.slice(name.length + 1)}`,
    factsOf(half)
      .map(([, text]) => text)
      .join(" · "),
  ])
}

const factsOf = (reading: {
  volts: number
  amps: number
  watts: number
}): Fact[] => [
  ["Voltage", quantity(reading.volts, "V")],
  ["Current", quantity(reading.amps, "A")],
  ["Power", quantity(reading.watts, "W")],
]
