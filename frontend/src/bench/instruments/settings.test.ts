import { expect, test } from "vitest"

import {
  changesToMeasure,
  evaluate,
  formulasFor,
  isUsed,
  outcomeOf,
  settingsOf,
  sweeperNow,
} from "@/bench/instruments/settings"
import type { Supply } from "@/bench/instruments/supplies"
import { newSweeper } from "@/bench/instruments/sweepers"

const current = (name: string, value: number, formula = ""): Supply => ({
  name,
  kind: "current",
  value,
  formula,
  positive: "B",
  negative: "E",
})
const numbers = (...supplies: Supply[]) =>
  evaluate(settingsOf(supplies, null, []))

test("a chain is worked out in the order that it needs, whatever the order on the bench", () => {
  const { values, problems } = evaluate(
    settingsOf(
      [
        current("A", 7, "B.Current * 2"),
        current("B", 7, "C.Current + 1"),
        current("C", 3),
      ],
      { celsius: 25, formula: "A.Current / 1 A * 5 °C" },
      []
    )
  )

  expect(problems).toEqual({})
  expect(values).toEqual({
    "A.Current": 8,
    "B.Current": 4,
    "C.Current": 3,
    "Environment.Temperature": 40,
  })
})

test("a circle is told at every setting in it, and what uses it has no value", () => {
  const { values, problems } = numbers(
    current("X", 1, "A.Current"),
    current("A", 1, "B.Current"),
    current("B", 1, "A.Current"),
    current("OK", 2)
  )

  const circle =
    "This goes round in a circle: A.Current → B.Current → A.Current."
  expect(problems).toEqual({
    "A.Current": circle,
    "B.Current": circle,
    "X.Current": "A.Current has no value.",
  })
  expect(values).toEqual({ "OK.Current": 2 })
})

test.each([
  ["A.Current", "This goes round in a circle: A.Current → A.Current."],
  ["X9.Current", 'There is no setting "X9.Current".'],
  // What it measures is not what it is set to.
  ["B.Voltage", 'There is no setting "B.Voltage".'],
  ["B.Current /", "The formula is not finished."],
  ["B.Current / 0", "This has no value, as when it is divided by 0."],
  ["B.Current / 10", null],
  ["5 V", "This is in V, and it has to be in A."],
  ["B.Current * 1 kΩ", "This is in V, and it has to be in A."],
  ["B.Current + 1 V", "A and V cannot be added."],
  ["5 V / 10 kΩ", null],
])("the problem of %s", (formula, problem) => {
  const settings = settingsOf([current("A", 1), current("B", 1)], null, [])
  expect(outcomeOf(settings, "A.Current", formula).problem).toBe(problem)
})

test("an environment refuses a formula that gives a temperature it cannot have", () => {
  const settings = settingsOf([], { celsius: 25, formula: "" }, [])
  expect(
    outcomeOf(settings, "Environment.Temperature", "100 * 4").problem
  ).toBe("This gives 400 °C, which Environment.Temperature cannot be set to.")
})

test("what is measured has numbers only, and everything that names a sweeper follows it", () => {
  const settings = settingsOf(
    [
      current("IC", 1, "S1.Value"),
      current("IB", 1, "S1.Value / 10"),
      current("I0", 7),
    ],
    null,
    [{ ...newSweeper([]), quantity: "current", start: 2 }]
  )
  const measured = (swept?: { name: string; value: number }) =>
    changesToMeasure([], 1, settings, swept).map(({ edit }) => edit)

  // At its start while it does not run.
  expect(measured()).toMatchObject([
    { name: "IC", value: 2, formula: "" },
    { name: "IB", value: 0.2, formula: "" },
  ])
  expect(measured({ name: "S1.Value", value: 0.05 })).toMatchObject([
    { name: "IC", value: 0.05, formula: "" },
    { name: "IB", value: 0.005, formula: "" },
  ])
})

const voltage = (name: string, formula: string): Supply => ({
  ...current(name, 5, formula),
  kind: "voltage",
})

test("the start, the end and the points of a sweeper follow from formulas", () => {
  const sweeper = {
    ...newSweeper([]),
    startFormula: "V1.Voltage / 10",
    endFormula: "S1.Start + 2 V",
    pointsFormula: "S1.End / 500 mV",
  }
  const evaluation = evaluate(settingsOf([voltage("V1", "")], null, [sweeper]))

  expect(evaluation.problems).toEqual({})
  expect(evaluation.values["S1.Value"]).toBe(0.5)
  expect(sweeperNow(sweeper, evaluation)).toMatchObject({
    start: 0.5,
    end: 2.5,
    points: 5,
  })
})

test.each([
  ["startFormula", "S1.Start", "5 mA", "This is in A, and it has to be in V."],
  [
    "pointsFormula",
    "S1.Points",
    "V1.Voltage",
    "This is in V, and it has to be a number without a unit.",
  ],
  [
    "pointsFormula",
    "S1.Points",
    "5 / 2",
    "This gives 2.5, which S1.Points cannot be set to.",
  ],
])(
  "a sweeper with %s refuses what %s cannot be",
  (key, name, formula, problem) => {
    const sweeper = { ...newSweeper([]), [key]: formula }
    const evaluation = evaluate(
      settingsOf([voltage("V1", "")], null, [sweeper])
    )
    expect(evaluation.problems[name]).toBe(problem)
    expect(sweeperNow(sweeper, evaluation)).toBeNull()
  }
)

test.each([
  ["startFormula", "S1.Start"],
  ["endFormula", "S1.End"],
  ["pointsFormula", "S1.Points"],
])("%s cannot follow from what the sweeper drives", (key, name) => {
  const sweeper = { ...newSweeper([]), [key]: "V1.Voltage / 1 V" }
  const { problems } = evaluate(
    settingsOf([voltage("V1", "S1.Value")], null, [sweeper])
  )
  expect(problems[name]).toMatch(/goes round in a circle/)
  expect(problems["V1.Voltage"]).toMatch(/goes round in a circle/)
})

test("along a series the points do not count, also with a formula that gives none", () => {
  const sweeper = {
    ...newSweeper([]),
    start: 1,
    series: "e6" as const,
    pointsFormula: "X9.Voltage",
  }
  const evaluation = evaluate(settingsOf([], null, [sweeper]))
  expect(evaluation.problems).toEqual({})
  expect(sweeperNow(sweeper, evaluation)).toMatchObject({ start: 1, end: 5 })
})

test("what formulas name is known, also when one of them has no value", () => {
  const evaluation = numbers(
    current("A", 1, "B.Current / 0"),
    current("B", 1),
    current("C", 1)
  )
  expect(isUsed(evaluation, "B.Current")).toBe(true)
  expect(isUsed(evaluation, "C.Current")).toBe(false)
})

test("nothing is measured while a formula has no value", () => {
  const settings = settingsOf([current("IB", 1, "IC.Current / 10")], null, [])
  expect(() => changesToMeasure([], 1, settings)).toThrow(
    'IB.Current: There is no setting "IC.Current".'
  )
})

test("a formula is offered what is on the bench, except what follows from it", () => {
  const settings = settingsOf(
    [
      current("A", 1),
      current("B", 1, "A.Current * 2"),
      current("C", 1, "B.Current"),
      current("D", 0.004),
    ],
    { celsius: 25, formula: "" },
    [newSweeper([])]
  )
  const offeredTo = (name: string) =>
    formulasFor(settings, name).names.map(({ text }) => text)

  expect(offeredTo("A.Current")).toEqual([
    "D.Current",
    "Environment.Temperature",
    "S1.Value",
    "S1.Start",
    "S1.End",
    "S1.Points",
  ])
  // Its value follows from its start.
  expect(offeredTo("S1.Start")).not.toContain("S1.Value")
  // By itself what is offered can be in another unit; as a plain number it always fits.
  const unitOf = new Map(settings.map(({ name, unit }) => [name, unit]))
  for (const { name } of settings) {
    for (const offered of offeredTo(name)) {
      const formula = `${offered} / 1 ${unitOf.get(offered)} * 0 + 25`
      expect(outcomeOf(settings, name, formula).problem).toBeNull()
    }
  }
  expect(formulasFor(settings, "A.Current").names[0]).toEqual({
    text: "D.Current",
    group: "D",
    name: "Current",
    detail: "4 mA",
  })
})
