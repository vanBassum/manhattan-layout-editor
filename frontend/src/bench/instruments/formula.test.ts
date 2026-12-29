import { expect, test } from "vitest"

import { parse, unitProblem } from "@/bench/instruments/formula"
import { nameOf } from "@/bench/instruments/units"

const sample = {
  "VCE.Current": 0.012,
  "IB.Current": 1e-4,
  "V.Voltage": 2,
  "My V-1.Voltage": 6,
}
const known = Object.keys(sample).map((name) => ({
  name,
  unit: name.endsWith("Current") ? "A" : "V",
}))
const valueOf = (text: string) => parse(text, known, "reading").valueOf(sample)
const unitOf = (text: string) => nameOf(parse(text, known, "reading").unit)

test.each([
  ["VCE.Current", 0.012],
  ["VCE.Current / IB.Current", 120],
  ["VCE.Current/IB.Current/2", 60],
  ["1 + 2 * V.Voltage", 5],
  ["(1 + 2) * V.Voltage", 6],
  ["10 - 3 - 2", 5],
  ["-V.Voltage * -1e3", 2000],
  ["VCE.Current * 1e+3", 12],
  // A name can have characters that mean something else in a formula.
  ["My V-1.Voltage - V.Voltage", 4],
  ["V.Voltage / 10 kΩ", 2e-4],
  ["V.Voltage + 500mV", 2.5],
  ["V.Voltage * 2k + 0,5", 4000.5],
])("%s is %d", (text, value) => {
  expect(valueOf(text)).toBeCloseTo(value, 9)
})

test.each([
  ["VCE.Curent", 'There is no reading "VCE.Curent".'],
  ["VCE.Currents", 'There is no reading "VCE.Currents".'],
  ["2 * X9.Voltage", 'There is no reading "X9.Voltage".'],
  ["VCE.Current /", "The formula is not finished."],
  ["(1 + 2", "A bracket is not closed."],
  ["1 2", '"2" does not belong there.'],
  ["1)", '")" does not belong there.'],
])("%s is refused", (text, message) => {
  expect(() => valueOf(text)).toThrow(message)
})

test.each([
  ["VCE.Current", "A"],
  ["VCE.Current / IB.Current", ""],
  ["V.Voltage * VCE.Current", "W"],
  ["V.Voltage / VCE.Current", "Ω"],
  ["V.Voltage / 1 kΩ + 1 mA", "A"],
  ["VCE.Current / V.Voltage", "S"],
  ["20 °C", "°C"],
  ["V.Voltage * V.Voltage / 2 W", "Ω"],
  ["V.Voltage * V.Voltage", "V^2"],
  // A plain number takes the unit of what it is added to, on both sides.
  ["1 + V.Voltage", "V"],
  ["V.Voltage - 1", "V"],
])("%s is in %s", (text, unit) => {
  expect(unitOf(text)).toBe(unit)
})

test.each([
  ["V.Voltage + VCE.Current", "V and A cannot be added."],
  ["V.Voltage - 5 mA", "A cannot be subtracted from V."],
  ["1 V + V.Voltage / 1 kΩ", "V and A cannot be added."],
])("%s mixes units", (text, message) => {
  expect(() => unitOf(text)).toThrow(message)
})

test("a field takes its own unit and plain numbers", () => {
  const problem = (text: string, wanted: string) =>
    unitProblem(parse(text, known, "reading").unit, wanted)

  expect(problem("V.Voltage", "V")).toBeNull()
  expect(problem("VCE.Current / IB.Current", "V")).toBeNull()
  expect(problem("V.Voltage", "A")).toBe("This is in V, and it has to be in A.")
  expect(problem("V.Voltage", "")).toBe(
    "This is in V, and it has to be a number without a unit."
  )
})

test("there is no value without a reading, or divided by 0", () => {
  const { valueOf: gain } = parse(
    "A.Current / B.Current",
    ["A.Current", "B.Current"].map((name) => ({ name, unit: "A" })),
    "reading"
  )
  expect(gain({ "A.Current": 1 })).toBeNaN()
  expect(Number.isFinite(gain({ "A.Current": 1, "B.Current": 0 }))).toBe(false)
})
