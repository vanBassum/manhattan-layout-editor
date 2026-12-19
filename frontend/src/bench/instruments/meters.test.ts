import { expect, test } from "vitest"

import { newMeter } from "@/bench/instruments/meters"

test("a new multimeter takes the first free name, and measures against ground when it can", () => {
  expect(newMeter(["M1", "V1"], ["IN", "GND", "OUT"])).toEqual({
    name: "M2",
    positive: "IN",
    negative: "GND",
  })
  expect(newMeter([], ["A", "B"])).toEqual({
    name: "M1",
    positive: "A",
    negative: "B",
  })
  expect(newMeter([], ["A"])).toBeNull()
})
