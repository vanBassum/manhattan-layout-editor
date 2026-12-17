import { expect, test } from "vitest"

import {
  chartOfChannels,
  isWaiting,
  rowOf,
  unitsWithAxis,
  type MeasuredChannel,
} from "@/viewer/simulation/channels/channelChart"

const channel = (
  key: string,
  unit: string | undefined,
  look: Partial<MeasuredChannel["look"]> = {}
): MeasuredChannel => ({
  key,
  title: key,
  unit,
  look: { hue: 0, isHidden: false, perDivision: null, offset: 0, ...look },
  valuesOf: () => [1, 2],
})

const chart = (...channels: MeasuredChannel[]) =>
  chartOfChannels(channels, null, new Set(), false)

/** The curves in sight, and the units of both axes. */
function seen(...channels: MeasuredChannel[]) {
  const { curves, scales } = chart(...channels)
  return [
    curves.map(({ column }) => column).join(),
    scales
      .slice(0, 2)
      .map(({ unit }) => unit)
      .join(),
  ]
}

test("the first unit gets the left axis and the second the right one, and the same unit shares it", () => {
  expect(
    seen(channel("gain", "dB"), channel("phase", "°"), channel("gain 2", "dB"))
  ).toEqual(["gain,phase,gain 2", "dB,°"])
})

test("a third unit waits, and comes by itself when an axis is free", () => {
  const [gain, phase, delay] = [
    channel("gain", "dB"),
    channel("phase", "°"),
    channel("delay", "s"),
  ]
  const all = [gain, phase, delay]
  expect(seen(...all)).toEqual(["gain,phase", "dB,°"])
  expect(all.map((c) => isWaiting(c, unitsWithAxis(all)))).toEqual([
    false,
    false,
    true,
  ])

  expect(seen(gain, delay)).toEqual(["gain,delay", "dB,s"])
  const hidden = channel("phase", "°", { isHidden: true })
  expect(seen(gain, hidden, delay)).toEqual(["gain,delay", "dB,s"])
  expect(isWaiting(hidden, ["dB", "s"])).toBe(false)
})

test("what is not in the circuit takes no axis", () => {
  expect(
    seen(channel("gone", undefined), channel("a", "V"), channel("b", "A"))
  ).toEqual(["a,b", "V,A"])
})

test("a scale that somebody set by hand leaves both units their axis", () => {
  const own = channel("own", "V", { perDivision: 2, offset: -4 })
  expect(seen(own, channel("volts", "V"), channel("amps", "A"))).toEqual([
    "own,volts,amps",
    "V,A",
  ])
  const { scales } = chart(own, channel("volts", "V"), channel("amps", "A"))
  expect(scales.map(({ id }) => id)).toEqual(["auto V", "auto A", "own own"])
  // Alone with its unit it has room for an axis of its own.
  expect(chart(channel("volts", "V"), own).scales[1].range).toEqual([-4, 12])
})

test("an axis has the colour of its channel as long as it is of one", () => {
  expect(chart(channel("a", "V")).scales[0].color).toBeDefined()
  expect(
    chart(channel("a", "V"), channel("b", "V"), channel("c", "V")).scales[0]
      .color
  ).toBeUndefined()
})

test("a trace is called as people write its value", () => {
  expect(rowOf(0.0000022, "F")).toBe("2.2 µF")
  expect(rowOf(75, "°C")).toBe("75 °C")
})
