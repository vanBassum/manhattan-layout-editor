const prefixes: [number, string][] = [
  [1e6, "M"],
  [1e3, "k"],
  [1, ""],
  [1e-3, "m"],
  [1e-6, "µ"],
  [1e-9, "n"],
  [1e-12, "p"],
]

/** Four digits with the prefix that fits, such as "438.3 µA": the same as in the drawing. */
export function quantity(value: number, unit: string): string {
  const rounded = Number(value.toPrecision(4))
  const prefix = prefixes.find(([scale]) => Math.abs(rounded) >= scale)
  return prefix
    ? `${Number((rounded / prefix[0]).toPrecision(4))} ${prefix[1]}${unit}`.trim()
    : `0 ${unit}`.trim()
}

/** A part of a whole, with a decimal where it matters on which side of 100 % it is. */
export const percentage = (part: number) =>
  `${Number((part * 100).toFixed(part > 0.9 && part < 1.1 ? 1 : 0))} %`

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
