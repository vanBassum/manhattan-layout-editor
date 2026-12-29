const prefixes: [number, string][] = [
  [1e9, "G"],
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
]

/** A level, an angle, a percentage or a ratio is never written with a prefix, as "-600 mdB" or "20 m%". */
export const hasPrefix = (unit: string) =>
  ["V", "A", "W", "Ω", "S", "F", "H", "Hz", "s"].includes(unit)

/**
 * How every measured value is written: three digits that count, with the prefix that fits, such as "438 µA". The backend
 * does the same in the drawing.
 */
export function quantity(value: number, unit: string, digits = 3): string {
  const rounded = Number(value.toPrecision(digits))
  if (!hasPrefix(unit)) {
    return `${rounded} ${unit}`.trim()
  }
  const prefix = prefixes.find(([scale]) => Math.abs(rounded) >= scale)
  return prefix
    ? `${Number((rounded / prefix[0]).toPrecision(digits))} ${prefix[1]}${unit}`.trim()
    : `0 ${unit}`.trim()
}

/** With five digits: for who points at a value to read it. */
export const preciseQuantity = (value: number, unit: string) =>
  quantity(value, unit, 5)

/** All of its digits, with the prefix that makes it short: to change it, and not only to read it. */
export function exactQuantity(value: number, unit: string): string {
  if (!hasPrefix(unit)) {
    return `${Number(value.toPrecision(12))} ${unit}`.trim()
  }
  const prefix = prefixes.find(([scale]) => Math.abs(value) >= scale)
  return prefix
    ? `${Number((value / prefix[0]).toPrecision(12))} ${prefix[1]}${unit}`
    : `${value} ${unit}`
}

/** What there is of what is allowed, such as "925 / 250 mW", or "3.55 W / 500 mW" when those have other prefixes. */
export function usedOf(actual: number, allowed: number, unit: string): string {
  const [used, most] = [actual, allowed].map((value) =>
    quantity(value, unit).split(" ")
  )
  return used[1] === most[1]
    ? `${used[0]} / ${most.join(" ")}`
    : `${used.join(" ")} / ${most.join(" ")}`
}

/** A part of a whole, with a decimal where it matters on which side of 100 % it is. */
export const percentage = (part: number) =>
  `${Number((part * 100).toFixed(part > 0.9 && part < 1.1 ? 1 : 0))} %`

/**
 * One step up or down, in the second digit that counts: 1.7 to 1.8, 98 to 99, 100 to 110. So it goes as easily through
 * microamperes as through volts, and never reaches 0 by itself. From 0 it starts at a thousandth.
 */
export function oneStep(value: number, direction: 1 | -1): number {
  if (value === 0) return direction * 1e-3
  const size = Math.abs(value)
  const isGrowing = value > 0 === direction > 0
  const [digits, power] = size.toExponential().split("e").map(Number)
  // Down from 1, 10 or 100 the digits are those of what is below it.
  const step = 10 ** (power - (digits === 1 && !isGrowing ? 2 : 1))
  const steps = Number((size / step).toPrecision(10))
  const next = isGrowing ? Math.floor(steps) + 1 : Math.ceil(steps) - 1
  return Math.sign(value) * Number((next * step).toPrecision(12))
}

/** What somebody typed as a number, also with a comma. Null when it is none. */
export function parseNumber(text: string): number | null {
  const number = Number(text.trim().replace(",", ".").replace("−", "-"))
  return text.trim() !== "" && Number.isFinite(number) ? number : null
}

/** A value with its prefix and perhaps its unit, such as "60m", "60 mA" or "0,06". Null when it is none. */
export function parseQuantity(text: string, unit: string): number | null {
  const trimmed = text.trim()
  const bare =
    unit !== "" && trimmed.endsWith(unit)
      ? trimmed.slice(0, -unit.length).trim()
      : trimmed
  const prefix = prefixes.find(
    ([, name]) => name !== "" && bare.replace(/u$/, "µ").endsWith(name)
  )
  const number = parseNumber(prefix ? bare.slice(0, -1) : bare)
  return number === null
    ? null
    : Number((number * (prefix?.[0] ?? 1)).toPrecision(12))
}
