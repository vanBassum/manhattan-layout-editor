import { expect, test } from "vitest"

import { chartOf } from "@/viewer/simulation/sweep/curves"
import type { SweepResult } from "@/viewer/simulation/sweep/sweep"

/** Two traces of three points. Along IN, VCE first goes up and then back, and has no value at a point that failed. */
const result = {
  x: { name: "IN", unit: "V", values: [1, 2, 3] },
  traces: { name: "Temperature", unit: "°C", values: [25, 75] },
  columns: [
    { name: "VCE", unit: "V", values: [1, 3, 2, -4, null, -5] },
    { name: "β(Q1)", unit: "", values: [100, 110, 120, 90, null, 95] },
  ],
  failed: [{ point: 4, reason: "Not measured." }],
  limits: { exceeded: [], unknown: [], coverage: [] },
} as unknown as SweepResult

const chart = (along: { reading: string; isAbsolute: boolean } | null) =>
  chartOf({
    result,
    channels: [{ reading: "β(Q1)", isAbsolute: false }],
    along,
    shown: [
      {
        key: "β(Q1)",
        title: "β(Q1)",
        unit: "",
        look: { hue: 0, isHidden: false, perDivision: null, offset: 0 },
      },
    ],
    hiddenTraces: new Set(),
    isDark: false,
  })

test("along a reading each trace keeps the order of the sweep, and the axis has every value once", () => {
  const { x, curves, marks } = chart({ reading: "VCE", isAbsolute: true })

  expect(x).toMatchObject({
    label: "|VCE|",
    unit: "V",
    values: [1, 2, 3, 4, 5],
  })
  expect(curves.map((curve) => curve.x)).toEqual([
    [1, 3, 2],
    [4, NaN, 5],
  ])
  expect(curves.map((curve) => curve.values)).toEqual([
    [100, 110, 120],
    [90, null, 95],
  ])
  // A point without a value of x has no place to say why.
  expect(marks).toEqual([])
})

test("along the parameter the curves share its values", () => {
  const { x, curves, marks } = chart(null)

  expect(x).toMatchObject({ label: "IN", values: [1, 2, 3] })
  expect(curves.map((curve) => curve.x)).toEqual([undefined, undefined])
  expect(marks).toHaveLength(1)
})
