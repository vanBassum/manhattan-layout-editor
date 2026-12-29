import { expect, test } from "vitest"

import { parse, unitProblem } from "@/bench/instruments/formula"
import { nameOf } from "@/bench/instruments/units"
import examples from "../../../../shared/formula-examples.json"

const sample = Object.fromEntries(
  Object.entries(examples.readings).map(([name, { value }]) => [name, value])
)
const known = Object.entries(examples.readings).map(([name, { unit }]) => ({
  name,
  unit,
}))
const unitOf = (text: string) => nameOf(parse(text, known, "reading").unit)

test.each(examples.formulas)(
  "the formula %j",
  ({ text, value, unit, problem }) => {
    if (problem) {
      expect(() => parse(text, known, "reading")).toThrow(problem)
      return
    }
    const formula = parse(text, known, "reading")
    expect(nameOf(formula.unit)).toBe(unit)
    const result = formula.valueOf(sample)
    if (value === null) expect(result).not.toSatisfy(Number.isFinite)
    else expect(result).toBeCloseTo(value!, 9)
  }
)

test.each([
  ["V.Voltage / VCE.Current", "Ω"],
  // A plain number takes the unit of what it is added to, on both sides.
  ["1 + V.Voltage", "V"],
  ["V.Voltage - 1", "V"],
])("%s is in %s", (text, unit) => {
  expect(unitOf(text)).toBe(unit)
})

test.each([["1 V + V.Voltage / 1 kΩ", "V and A cannot be added."]])(
  "%s mixes units",
  (text, message) => {
    expect(() => unitOf(text)).toThrow(message)
  }
)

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
