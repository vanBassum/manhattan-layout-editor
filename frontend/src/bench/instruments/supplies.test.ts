import { expect, test } from "vitest"

import { inMode, newSupply, nextName } from "@/bench/instruments/supplies"

test("a new source takes the first name that is free, also of the parts", () => {
  expect(nextName([])).toBe("V1")
  expect(nextName(["V1", "V3"])).toBe("V2")
  expect(nextName(["V1", "I1", "R1"])).toBe("V2")
})

test("a new source keeps a voltage, back to ground when it can, and else on any two terminals", () => {
  expect(newSupply([], ["GND", "IN", "OUT"])).toEqual({
    name: "V1",
    kind: "voltage",
    value: 5,
    formula: "",
    positive: "IN",
    negative: "GND",
  })
  expect(newSupply([], ["B", "C", "E"])).toMatchObject({
    positive: "B",
    negative: "C",
  })
  expect(newSupply([], ["B"])).toBeNull()
})

test("in the other mode a source starts again, on the same terminals", () => {
  const source = newSupply([], ["C", "E"])!

  expect(inMode(source, "current")).toEqual({
    ...source,
    kind: "current",
    value: 1e-3,
  })
  expect(inMode(source, "voltage")).toBe(source)
})
