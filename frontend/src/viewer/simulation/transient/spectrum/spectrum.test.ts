import { expect, test } from "vitest"

import {
  chartOfSpectrum,
  usualLook,
  type CurveSpectrum,
} from "@/viewer/simulation/transient/spectrum/spectrum"
import type { TransientResult } from "@/viewer/simulation/transient/transient"

/** 1 V of 1 kHz, 0.5 V of 1.3 kHz, and what they make together at 700 Hz. */
const spectrum: CurveSpectrum = {
  values: [0, 0.001, 1, 0.5, 0],
  direct: 2,
  reference: { hertz: 1000, rms: 1, isSignal: true },
  harmonics: [],
  distortion: null,
  limit: 1e-5,
  isSettled: null,
  peaks: [
    { hertz: 1000, rms: 1, decibels: 0, harmonic: null },
    { hertz: 1300, rms: 0.5, decibels: -6, harmonic: null },
    { hertz: 700, rms: 0.001, decibels: -60, harmonic: null },
  ],
  warnings: [],
}
const result = {
  readings: [{ reading: "OUT", unit: "V" }],
  traces: null,
  spectrum: {
    setup: {},
    traces: [
      {
        stretch: { tones: [1000, 1300], upTo: 2000 },
        problem: null,
        hertz: [400, 700, 1000, 1300, 1600],
        curves: [spectrum],
        warnings: [],
      },
    ],
  },
} as unknown as TransientResult

const chart = (update: Partial<typeof usualLook>) =>
  chartOfSpectrum({
    result,
    shown: [
      {
        key: "OUT",
        title: "OUT",
        unit: "dBc",
        look: { hue: 0, isHidden: false, perDivision: null, offset: 0 },
      },
    ],
    look: { ...usualLook, ...update },
    hiddenTraces: new Set(),
    isDark: false,
  })

test("every signal has its name, and another peak only when that is asked for", () => {
  const names = (hasPeaks: boolean) =>
    chart({ hasPeaks }).callouts?.map(({ text }) => text)

  expect(names(false)).toEqual(["1 kHz", "1.3 kHz"])
  expect(names(true)).toEqual(["1 kHz", "1.3 kHz", "700 Hz"])
})

test("what is nothing has no level, and the axis ends a bit under what is known", () => {
  const { curves, scales, floor } = chart({ hasDirect: true })

  expect(curves[0].values[0]).toBeCloseTo(6.02, 2)
  expect(curves[0].values[1]).toBeNull()
  expect(floor?.value).toBeCloseTo(-100)
  expect(scales[0].range?.[0]).toBe(-120)
})
