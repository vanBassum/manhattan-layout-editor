import {
  exactQuantity,
  hasPrefix,
  parseNumber,
  parseQuantity,
} from "@/components/quantity"

/** How a number is written in a field, with its unit apart, and how what is typed over it is read. */
export interface NumberText {
  /** Such as "500". Empty without a value. */
  number: string
  /** Such as "mV": the unit with the prefix that makes the number short. */
  unit: string
  /**
   * A number alone is in the unit that is shown; with a prefix or a unit it is what it says, so 20k, 20 kHz and 500 mV
   * can always be typed. Null when it is no number.
   */
  read: (text: string) => number | null
}

export function numberTextOf(value: number | null, unit: string): NumberText {
  const { number, shown, scale } = writtenOf(value, unit)
  return {
    number,
    unit: shown,
    read: (text) => {
      const bare = parseNumber(text)
      return bare !== null
        ? Number((bare * scale).toPrecision(12))
        : (parseQuantity(text, unit) ?? parseQuantity(text, baseOf(unit).base))
    },
  }
}

/** A peak value is written as its unit with pk after it: the prefix comes before both, as in mVpk. */
function baseOf(unit: string) {
  return unit.endsWith("pk") && unit !== "pk"
    ? { base: unit.slice(0, -2), after: "pk" }
    : { base: unit, after: "" }
}

/** The number, the unit with its prefix, and what that prefix is worth. */
function writtenOf(value: number | null, unit: string) {
  const { base, after } = baseOf(unit)
  if (value === null || !hasPrefix(base)) {
    return {
      number: value === null ? "" : `${Number(value.toPrecision(12))}`,
      shown: unit,
      scale: 1,
    }
  }
  // Such as "500 mV": the number, and the prefix with the unit.
  const [number, withPrefix] = exactQuantity(value, base).split(" ")
  const prefix = withPrefix.slice(0, -base.length)
  return {
    number,
    shown: `${withPrefix}${after}`,
    scale: prefix === "" ? 1 : (parseQuantity(`1${prefix}`, "") ?? 1),
  }
}
