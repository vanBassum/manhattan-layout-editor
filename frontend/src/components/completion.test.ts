import { expect, test } from "vitest"

import {
  completeName,
  completeUnit,
  completeWhole,
  type Completion,
} from "@/components/completion"

const names = ["V1.Voltage", "S1.Value", "Environment.Temperature"].map(
  (text) => ({ text })
)
const textsOf = ({ suggestions }: Completion) =>
  suggestions.map(({ text }) => text)
/** With the caret at the bar. */
const at = (marked: string) => {
  const caret = marked.indexOf("|")
  return completeName(marked.replace("|", ""), caret, names)
}

test("a name is completed where the caret is, and the rest of the formula stays", () => {
  expect(at("2 * s1|")).toEqual({
    from: 4,
    to: 6,
    suggestions: [{ text: "S1.Value" }],
  })
  // The whole name is replaced, also when the caret is in it.
  expect(at("V|1.Volt / 2")).toMatchObject({ from: 0, to: 7 })
})

test("where a value has to come every name fits, and after a value none does", () => {
  for (const text of ["|", "(|", "V1.Voltage / |", "-|"]) {
    expect(textsOf(at(text))).toHaveLength(names.length)
  }
  for (const text of ["V1.Voltage |", "2 |", "2|", "V1.Voltage|"]) {
    expect(textsOf(at(text))).toEqual([])
  }
})

test("what begins with the word comes before what has it somewhere", () => {
  expect(textsOf(at("v|"))).toEqual([
    "V1.Voltage",
    "S1.Value",
    "Environment.Temperature",
  ])
})

test("a field that is one name is completed whole, and shows all until it is changed", () => {
  const terminals = [{ text: "GND" }, { text: "OUT" }]
  const textsFor = (text: string) =>
    textsOf(completeWhole(text, "GND", terminals))
  expect(textsFor("GND")).toEqual(["GND", "OUT"])
  expect(textsFor("ou")).toEqual(["OUT"])
  expect(textsFor("OUT")).toEqual([])
})

const unitsFor = (text: string, unit: string) =>
  textsOf(completeUnit(text, text.length, unit, ["V", "A", "Ω"]))

test("a unit is offered after a space or a letter, and not for a number alone", () => {
  expect(unitsFor("5", "A")).toEqual([])
  expect(unitsFor("5 ", "A")).toEqual(["5 A", "5 mA", "5 µA", "5 nA", "5 kA"])
  expect(unitsFor("1.5u", "A")).toEqual(["1.5 µA"])
  expect(unitsFor("20 ", "°C")).toEqual(["20 °C"])
  expect(unitsFor("5 mA", "A")).toEqual([])
  expect(unitsFor("5 ", "")).toEqual([])
})

test("in a formula a number can be in any unit, once a letter says so", () => {
  expect(unitsFor("V1.Voltage / 10 ", "A")).toEqual([])
  expect(unitsFor("V1.Voltage / 10 k", "A")).toEqual([
    "10 kV",
    "10 kA",
    "10 kΩ",
  ])
  // There is no Ω on a keyboard.
  expect(unitsFor("V1.Voltage / 10ko", "A")).toEqual(["10 kΩ"])
  expect(unitsFor("V1", "A")).toEqual([])
  expect(completeUnit("2 * 5m", 6, "A", ["A"])).toMatchObject({
    from: 4,
    to: 6,
  })
})
