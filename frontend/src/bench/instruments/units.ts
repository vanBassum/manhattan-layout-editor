/** What a value is in, as powers of V, A and °C: a watt is V times A, so [1, 1, 0]. A plain number has none. */
export type Unit = readonly [volts: number, amps: number, degrees: number]

export const noUnit: Unit = [0, 0, 0]

/** The units that can be written after a number, and that have a name of their own. */
const named: Record<string, Unit> = {
  V: [1, 0, 0],
  A: [0, 1, 0],
  W: [1, 1, 0],
  Ω: [1, -1, 0],
  S: [-1, 1, 0],
  "°C": [0, 0, 1],
}
export const unitNames = Object.keys(named)

/** @param name Empty for a plain number. */
export const unitNamed = (name: string): Unit =>
  name === "" ? noUnit : named[name]

export const isSameUnit = (a: Unit, b: Unit) =>
  a.every((power, k) => power === b[k])

export const isPlain = (unit: Unit) => isSameUnit(unit, noUnit)

/** Of two values that are multiplied, or divided with a power of -1. */
export const combined = (a: Unit, b: Unit, power: 1 | -1): Unit => [
  a[0] + power * b[0],
  a[1] + power * b[1],
  a[2] + power * b[2],
]

/** How it is written, such as "Ω", or "V^2" when it has no name of its own. Empty for a plain number. */
export function nameOf(unit: Unit): string {
  const name = unitNames.find((name) => isSameUnit(named[name], unit))
  if (name !== undefined) return name
  return ["V", "A", "°C"]
    .map((base, k) => ({ base, power: unit[k] }))
    .filter(({ power }) => power !== 0)
    .map(({ base, power }) => (power === 1 ? base : `${base}^${power}`))
    .join("·")
}
