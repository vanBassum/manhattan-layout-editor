import { expect, test } from "vitest"

import {
  plotOf,
  plotReadingsOf,
  sampleOf,
  withInstrumentRenamed,
  type Plotter,
} from "@/bench/instruments/plotters"
import { newSweeper } from "@/bench/instruments/sweepers"

const plotter: Plotter = {
  name: "P1",
  x: "VCE.Current",
  y: "VCE.Current / IB.Current",
  isLogX: false,
  isLogY: false,
  series: "",
}
const readings = plotReadingsOf({
  supplies: [
    {
      name: "VCE",
      kind: "voltage",
      value: 1,
      formula: "",
      positive: "C",
      negative: "E",
    },
    {
      name: "IB",
      kind: "current",
      value: 1e-5,
      formula: "",
      positive: "B",
      negative: "E",
    },
  ],
  meters: [{ name: "M1", positive: "B", negative: "E" }],
  environment: { celsius: 25, formula: "" },
  sweepers: [newSweeper([])],
})

const colorOf = (series: number) => `color ${series}`

test("every reading that can be chosen is measured", () => {
  const sample = sampleOf(
    {
      supplies: [
        { name: "VCE", kind: "voltage", volts: 1, amps: 2, watts: 3 },
        { name: "IB", kind: "current", volts: 4, amps: 5, watts: 6 },
      ],
      meters: [{ name: "M1", volts: 7 }],
    },
    8,
    { "S1.Value": 9 }
  )

  expect(readings.map(({ name }) => sample[name])).toEqual([
    1, 2, 3, 4, 5, 6, 7, 8, 9,
  ])
})

test("samples come along the axes in the order they were recorded", () => {
  const samples = [
    { "VCE.Current": 0.002, "IB.Current": 0.00001 },
    { "VCE.Current": 0.001, "IB.Current": 0.00001 },
  ]

  const { data, problems, leftOut } = plotOf(
    plotter,
    samples,
    readings,
    colorOf
  )

  expect([problems, leftOut]).toEqual([[], 0])
  expect(data!.x).toEqual({
    label: "VCE.Current",
    unit: "A",
    values: [0.001, 0.002],
  })
  expect(data!.curves[0].x).toEqual([0.002, 0.001])
  expect(data!.curves[0].values[0]).toBeCloseTo(200)
  // Amperes by amperes.
  expect(data!.scales[0].unit).toBe("")
  const power = { ...plotter, y: "VCE.Current * 5 V" }
  expect(plotOf(power, samples, readings, colorOf).data!.scales[0].unit).toBe(
    "W"
  )
})

test("what has no place on the axes is counted, not hidden", () => {
  const samples = [
    { "VCE.Current": 0.001, "IB.Current": 0.00001 },
    { "VCE.Current": 0.001, "IB.Current": 0 },
    { "VCE.Current": -0.001, "IB.Current": 0.00001 },
  ]

  expect(plotOf(plotter, samples, readings, colorOf).leftOut).toBe(1)
  for (const log of [{ isLogX: true }, { isLogY: true }]) {
    expect(
      plotOf({ ...plotter, ...log }, samples, readings, colorOf).leftOut
    ).toBe(2)
  }
})

test("a formula that cannot be read says why, and on which axis", () => {
  expect(
    plotOf({ ...plotter, y: "IC.Current" }, [], readings, colorOf).problems
  ).toEqual(['Y: There is no reading "IC.Current".'])
  expect(
    plotOf({ ...plotter, x: "VCE.Voltage + IB.Current" }, [], readings, colorOf)
      .problems
  ).toEqual(["X: V and A cannot be added."])
})

test("a renamed instrument is renamed in the formulas, and others are not", () => {
  expect(
    withInstrumentRenamed(
      {
        ...plotter,
        x: "V1.Voltage",
        y: "V11.Current / V1.Current",
        series: "V1.Power",
      },
      "V1",
      "V$1"
    )
  ).toMatchObject({
    x: "V$1.Voltage",
    y: "V11.Current / V$1.Current",
    series: "V$1.Power",
  })
})

test("every value of the series has its own points, also when it comes back", () => {
  const at = (volts: number, current: number) => ({
    "VCE.Voltage": volts,
    "VCE.Current": current,
    "IB.Current": 1e-5,
  })
  // Measured, 1 V is not always exactly 1 V.
  const samples = [at(1, 1e-3), at(5, 3e-3), at(1.0000000001, 2e-3)]
  const bySeries = { ...plotter, series: "VCE.Voltage" }

  const { data, series } = plotOf(bySeries, samples, readings, colorOf)

  expect(series).toEqual([
    { name: "1 V", color: "color 0" },
    { name: "5 V", color: "color 1" },
  ])
  expect(data!.curves.map(({ row, color, x }) => [row, color, x])).toEqual([
    ["1 V", "color 0", [1e-3, 2e-3]],
    ["5 V", "color 1", [3e-3]],
  ])
  expect(plotOf(plotter, samples, readings, colorOf)).toMatchObject({
    series: [],
    data: { curves: [{ row: null, x: [1e-3, 3e-3, 2e-3] }] },
  })
  // What cannot be read gives no points, instead of points that are not told apart.
  expect(
    plotOf({ ...plotter, series: "V9.Voltage" }, samples, readings, colorOf)
  ).toMatchObject({
    data: null,
    problems: ['Series: There is no reading "V9.Voltage".'],
  })
})
