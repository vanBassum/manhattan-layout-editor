import { expect, test } from "vitest"

import { parseFormula } from "@/bench/instruments/formula"

const sample = {
  "VCE.Current": 0.012,
  "IB.Current": 1e-4,
  "V.Voltage": 2,
  "My V-1.Voltage": 6,
}
const valueOf = (text: string) =>
  parseFormula(text, Object.keys(sample))(sample)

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

test("there is no value without a reading, or divided by 0", () => {
  const gain = parseFormula("A.Current / B.Current", ["A.Current", "B.Current"])
  expect(gain({ "A.Current": 1 })).toBeNaN()
  expect(Number.isFinite(gain({ "A.Current": 1, "B.Current": 0 }))).toBe(false)
})
