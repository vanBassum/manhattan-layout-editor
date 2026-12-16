import { expect, test } from "vitest"

import { parseNumber, quantity } from "@/viewer/simulation/quantity"

test.each([
  [0.0004383359, "A", "438.3 µA"],
  [-0.001743435, "V", "-1.743 mV"],
  [11.99996, "V", "12 V"],
  [0.00099999, "A", "1 mA"],
  [4700, "Ω", "4.7 kΩ"],
  [0, "V", "0 V"],
  [1e-15, "A", "0 A"],
])("%d %s is written as %s", (value, unit, text) => {
  expect(quantity(value, unit)).toBe(text)
})

test.each([
  ["12", 12],
  ["-1,5", -1.5],
  ["−3", -3],
  ["", null],
  ["12 V", null],
])("%s is read as %s", (text, value) => {
  expect(parseNumber(text)).toBe(value)
})
