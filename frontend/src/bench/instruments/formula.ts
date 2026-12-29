import {
  combined,
  isPlain,
  isSameUnit,
  nameOf,
  unitNamed,
  unitNames,
  type Unit,
} from "@/bench/instruments/units"
import { parseQuantity } from "@/components/quantity"

/** What the instruments read at one moment, by the name of each reading, such as "VCE.Current". */
export type Sample = Record<string, number>

/** Something that a formula can name, such as "VCE.Current" in "A". */
export interface Named {
  name: string
  /** Empty for a plain number. */
  unit: string
}

/** A formula, or a part of it. */
interface Term {
  /** Not finite when it has no value, as with a reading that was not there, or a division by 0. */
  valueOf: (sample: Sample) => number
  /** A plain number has none, and takes the unit of where it stands: it can be added to volts, or be volts. */
  unit: Unit
}

export interface Formula extends Term {
  /** The names in it. */
  uses: Set<string>
}

/** Such as "10", "1e-3", "10 kΩ" or "5mA". */
const numberPattern = new RegExp(
  `^(?:\\d+[.,]?\\d*|[.,]\\d+)(?:[eE][+-]?\\d+)?(?:\\s*[GMkmuµnp]?(${unitNames.join("|")})|\\s*[GMkmuµnp])?(?![\\w.])`
)

/**
 * Reads a formula of names, numbers with or without a unit, + - * / and brackets. Throws an error for who typed it when
 * it is none, also when it adds what is not in the same unit.
 * @param known Everything there is to name. The longest that fits counts, so a name can have any character.
 * @param kind What the names are of, for who typed another one.
 */
export function parse(
  text: string,
  known: Named[],
  kind: "reading" | "setting"
): Formula {
  const names = [...known].sort((a, b) => b.name.length - a.name.length)
  const uses = new Set<string>()
  let rest = text.trimStart()

  function take(length: number): string {
    const taken = rest.slice(0, length)
    rest = rest.slice(length).trimStart()
    return taken
  }

  function sum(): Term {
    let left = product()
    while (rest[0] === "+" || rest[0] === "-") {
      const sign = take(1) === "+" ? 1 : -1
      const [a, b] = [left, product()]
      if (!isPlain(a.unit) && !isPlain(b.unit) && !isSameUnit(a.unit, b.unit)) {
        const [one, other] = [nameOf(a.unit), nameOf(b.unit)]
        throw new Error(
          sign === 1
            ? `${one} and ${other} cannot be added.`
            : `${other} cannot be subtracted from ${one}.`
        )
      }
      left = {
        valueOf: (sample) => a.valueOf(sample) + sign * b.valueOf(sample),
        unit: isPlain(a.unit) ? b.unit : a.unit,
      }
    }
    return left
  }

  function product(): Term {
    let left = factor()
    while (rest[0] === "*" || rest[0] === "/") {
      const isTimes = take(1) === "*"
      const [a, b] = [left, factor()]
      left = {
        valueOf: isTimes
          ? (sample) => a.valueOf(sample) * b.valueOf(sample)
          : (sample) => a.valueOf(sample) / b.valueOf(sample),
        unit: combined(a.unit, b.unit, isTimes ? 1 : -1),
      }
    }
    return left
  }

  function factor(): Term {
    if (rest === "") throw new Error("The formula is not finished.")
    if (rest[0] === "-") {
      take(1)
      const { valueOf, unit } = factor()
      return { valueOf: (sample) => -valueOf(sample), unit }
    }
    if (rest[0] === "(") {
      take(1)
      const inside = sum()
      if (!rest.startsWith(")")) throw new Error("A bracket is not closed.")
      take(1)
      return inside
    }
    const named = names.find(
      ({ name }) =>
        rest.startsWith(name) && !/^\w/.test(rest.slice(name.length))
    )
    if (named) {
      const { name, unit } = named
      take(name.length)
      uses.add(name)
      return {
        valueOf: (sample) => sample[name] ?? NaN,
        unit: unitNamed(unit),
      }
    }
    const number = numberPattern.exec(rest)
    if (number) {
      const [written, unit = ""] = number
      take(written.length)
      const value = parseQuantity(written, unit)!
      return { valueOf: () => value, unit: unitNamed(unit) }
    }
    throw new Error(
      `There is no ${kind} "${/^[^\s+*/()-]+|^./.exec(rest)![0]}".`
    )
  }

  const { valueOf, unit } = sum()
  if (rest !== "") throw new Error(`"${rest}" does not belong there.`)
  return { valueOf, unit, uses }
}

/** Why a formula in this unit cannot be the value of a field in another. Null when it can. */
export function unitProblem(unit: Unit, wanted: string): string | null {
  if (isPlain(unit) || isSameUnit(unit, unitNamed(wanted))) return null
  return `This is in ${nameOf(unit)}, and it has to be ${wanted === "" ? "a number without a unit" : `in ${wanted}`}.`
}

/** The same formula, when an instrument that it names is called otherwise. */
export function withInstrumentRenamedIn(
  formula: string,
  from: string,
  to: string
): string {
  const name = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return formula.replace(
    new RegExp(
      `(?<![\\w.])${name}(?=\\.(Voltage|Current|Power|Value|Start|End|Points)\\b)`,
      "g"
    ),
    () => to
  )
}
