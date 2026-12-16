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

/** What somebody typed as a number, also with a comma. Null when it is none. */
export function parseNumber(text: string): number | null {
  const number = Number(text.trim().replace(",", ".").replace("−", "-"))
  return text.trim() !== "" && Number.isFinite(number) ? number : null
}
