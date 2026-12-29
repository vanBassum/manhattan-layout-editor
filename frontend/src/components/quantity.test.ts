import { expect, test } from "vitest"

import {
  exactQuantity,
  parseNumber,
  parseQuantity,
  preciseQuantity,
  quantity,
  usedOf,
  oneStep,
} from "@/components/quantity"

test.each([
  [0.0004383359, "A", "438 µA"],
  [-0.001743435, "V", "-1.74 mV"],
  [123.456, "W", "123 W"],
  [12.345, "W", "12.3 W"],
  [0.23, "W", "230 mW"],
  [0.000001234, "A", "1.23 µA"],
  [123456, "Hz", "123 kHz"],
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

test("a value is read with a prefix and a unit, or without", () => {
  expect(
    ["60m", "60 mA", "0,06", "-2.2 µA", "5u", "1 A", "1 V", "x"].map((text) =>
      parseQuantity(text, "A")
    )
  ).toEqual([0.06, 0.06, 0.06, -2.2e-6, 5e-6, 1, null, null])
})

test("a frequency gets the prefix that fits, and a level, an angle or a ratio none", () => {
  expect(quantity(1258.925411794167, "Hz")).toBe("1.26 kHz")
  expect(quantity(2.4e9, "Hz")).toBe("2.4 GHz")
  expect(quantity(-0.6, "dB")).toBe("-0.6 dB")
  expect(quantity(0.02, "%")).toBe("0.02 %")
  expect(quantity(0.5, "")).toBe("0.5")
})

test("who points at a value reads more of it", () => {
  expect(preciseQuantity(0.0004383359, "A")).toBe("438.34 µA")
  expect(preciseQuantity(54.72, "V")).toBe("54.72 V")
})

test("what is used and what is allowed share their unit when they can", () => {
  expect(usedOf(0.925, 0.25, "W")).toBe("925 / 250 mW")
  expect(usedOf(3.55, 0.5, "W")).toBe("3.55 W / 500 mW")
})

test("a value to change keeps all of its digits", () => {
  expect(
    [1, 1e8, 12345.678, 0.05, 0].map((value) => exactQuantity(value, "Hz"))
  ).toEqual(["1 Hz", "100 MHz", "12.345678 kHz", "50 mHz", "0 Hz"])
  expect(parseQuantity(exactQuantity(12345.678, "Hz"), "Hz")).toBe(12345.678)
})

test.each([
  [1, 2, 0.5],
  [2, 5, 1],
  [5, 10, 2],
  [1.7, 2, 1],
  [10e-6, 20e-6, 5e-6],
  [99, 100, 50],
  [100, 200, 50],
  [-5, -2, -10],
  [-1, -0.5, -2],
  [0, 0.001, -0.001],
])("a step from %d is %d up and %d down", (from, up, down) => {
  const stops = [1, 2, 5]
  expect([oneStep(from, 1, stops), oneStep(from, -1, stops)]).toEqual([
    up,
    down,
  ])
})
