import { expect, test } from "vitest"

import { newSupply, nextName } from "@/bench/instruments/supplies"

test("a new one takes the first name that is free, also of the parts", () => {
  expect(nextName("voltage", [])).toBe("V1")
  expect(nextName("voltage", ["V1", "V3"])).toBe("V2")
  expect(nextName("current", ["V1", "I1", "R1"])).toBe("I2")
})

test("a new one goes back to ground when it can, and else to any two terminals", () => {
  expect(newSupply("voltage", [], ["GND", "IN", "OUT"])).toEqual({
    name: "V1",
    kind: "voltage",
    value: 5,
    positive: "IN",
    negative: "GND",
  })
  expect(newSupply("current", [], ["B", "C", "E"])).toMatchObject({
    name: "I1",
    value: 1e-3,
    positive: "B",
    negative: "C",
  })
  expect(newSupply("voltage", [], ["B"])).toBeNull()
})
