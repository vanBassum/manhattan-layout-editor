import { expect, test } from "vitest"

import {
  plotOf,
  plotReadingsOf,
  sampleOf,
  withInstrumentRenamed,
  type Plotter,
} from "@/bench/instruments/plotters"

const plotter: Plotter = {
  name: "P1",
  x: "VCE.Current",
  y: "VCE.Current / IB.Current",
  isLogX: false,
  isLogY: false,
}
const readings = plotReadingsOf(
  [
    { name: "VCE", kind: "voltage", value: 1, positive: "C", negative: "E" },
    { name: "IB", kind: "current", value: 1e-5, positive: "B", negative: "E" },
  ],
  [{ name: "M1", positive: "B", negative: "E" }]
)

test("every reading that can be chosen is measured", () => {
  const sample = sampleOf({
    supplies: [
      { name: "VCE", kind: "voltage", volts: 1, amps: 2, watts: 3 },
      { name: "IB", kind: "current", volts: 4, amps: 5, watts: 6 },
    ],
    meters: [{ name: "M1", volts: 7 }],
  })

  expect(readings.map(({ name }) => sample[name])).toEqual([
    1, 2, 3, 4, 5, 6, 7,
  ])
})

test("samples come along the axes in the order they were recorded", () => {
  const samples = [
    { "VCE.Current": 0.002, "IB.Current": 0.00001 },
    { "VCE.Current": 0.001, "IB.Current": 0.00001 },
  ]

  const { data, problems, leftOut } = plotOf(plotter, samples, readings, "red")

  expect([problems, leftOut]).toEqual([[], 0])
  expect(data!.x).toEqual({
    label: "VCE.Current",
    unit: "A",
    values: [0.001, 0.002],
  })
  expect(data!.curves[0].x).toEqual([0.002, 0.001])
  expect(data!.curves[0].values[0]).toBeCloseTo(200)
  // The unit of a formula is not known.
  expect(data!.scales[0].unit).toBe("")
})

test("what has no place on the axes is counted, not hidden", () => {
  const samples = [
    { "VCE.Current": 0.001, "IB.Current": 0.00001 },
    { "VCE.Current": 0.001, "IB.Current": 0 },
    { "VCE.Current": -0.001, "IB.Current": 0.00001 },
  ]

  expect(plotOf(plotter, samples, readings, "red").leftOut).toBe(1)
  for (const log of [{ isLogX: true }, { isLogY: true }]) {
    expect(
      plotOf({ ...plotter, ...log }, samples, readings, "red").leftOut
    ).toBe(2)
  }
})

test("a formula that cannot be read says why, and on which axis", () => {
  expect(
    plotOf({ ...plotter, y: "IC.Current" }, [], readings, "red").problems
  ).toEqual(['Y: There is no reading "IC.Current".'])
})

test("a renamed instrument is renamed in the formulas, and others are not", () => {
  expect(
    withInstrumentRenamed(
      { ...plotter, x: "V1.Voltage", y: "V11.Current / V1.Current" },
      "V1",
      "V$1"
    )
  ).toMatchObject({ x: "V$1.Voltage", y: "V11.Current / V$1.Current" })
})
