import { expect, test } from "vitest"

import {
  completeChoice,
  completeName,
  completeUnit,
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

test("a choice is completed whole", () => {
  const options = [{ text: "Linear" }, { text: "Log" }]
  expect(textsOf(completeChoice("lo", options))).toEqual(["Log"])
  expect(textsOf(completeChoice("Log", options))).toEqual([])
})

test("a unit is offered after a space or a letter, and not for a number alone", () => {
  expect(textsOf(completeUnit("5", "A"))).toEqual([])
  expect(textsOf(completeUnit("5 ", "A"))).toEqual([
    "5 A",
    "5 mA",
    "5 µA",
    "5 nA",
    "5 kA",
  ])
  expect(textsOf(completeUnit("1.5u", "A"))).toEqual(["1.5 µA"])
  expect(textsOf(completeUnit("20 ", "°C"))).toEqual(["20 °C"])
  expect(textsOf(completeUnit("5 mA", "A"))).toEqual([])
  expect(textsOf(completeUnit("5 ", ""))).toEqual([])
})
