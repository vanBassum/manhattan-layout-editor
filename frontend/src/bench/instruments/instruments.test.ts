import { expect, test } from "vitest"

import { nextName } from "@/bench/instruments/instruments"

test("a new instrument takes the first name that is free, also of the parts", () => {
  expect(nextName([], "V")).toBe("V1")
  expect(nextName(["V1", "V3"], "V")).toBe("V2")
  expect(nextName(["V1", "I1", "R1"], "V")).toBe("V2")
})
