/** What the instruments read at one moment, by the name of each reading, such as "VCE.Current". */
export type Sample = Record<string, number>

/** The value of a formula. Not finite when it has none, as with a reading that was not there, or a division by 0. */
export type Formula = (sample: Sample) => number

/** A formula of readings, as {@link parse} reads it. */
export const parseFormula = (text: string, readings: string[]): Formula =>
  parse(text, readings, "reading").valueOf

/**
 * Reads a formula of names, numbers, + - * / and brackets. Throws an error for who typed it when it is none.
 * @param known All names there are. The longest that fits counts, so a name can have any character.
 * @param kind What the names are of, for who typed another one.
 */
export function parse(
  text: string,
  known: string[],
  kind: "reading" | "setting"
): { valueOf: Formula; uses: Set<string> } {
  const names = [...known].sort((a, b) => b.length - a.length)
  const uses = new Set<string>()
  let rest = text.trimStart()

  function take(length: number): string {
    const taken = rest.slice(0, length)
    rest = rest.slice(length).trimStart()
    return taken
  }

  function sum(): Formula {
    let left = product()
    while (rest[0] === "+" || rest[0] === "-") {
      const sign = take(1) === "+" ? 1 : -1
      const [a, b] = [left, product()]
      left = (sample) => a(sample) + sign * b(sample)
    }
    return left
  }

  function product(): Formula {
    let left = factor()
    while (rest[0] === "*" || rest[0] === "/") {
      const isTimes = take(1) === "*"
      const [a, b] = [left, factor()]
      left = isTimes
        ? (sample) => a(sample) * b(sample)
        : (sample) => a(sample) / b(sample)
    }
    return left
  }

  function factor(): Formula {
    if (rest === "") throw new Error("The formula is not finished.")
    if (rest[0] === "-") {
      take(1)
      const value = factor()
      return (sample) => -value(sample)
    }
    if (rest[0] === "(") {
      take(1)
      const value = sum()
      if (!rest.startsWith(")")) throw new Error("A bracket is not closed.")
      take(1)
      return value
    }
    const name = names.find(
      (name) => rest.startsWith(name) && !/^\w/.test(rest.slice(name.length))
    )
    if (name !== undefined) {
      take(name.length)
      uses.add(name)
      return (sample) => sample[name] ?? NaN
    }
    const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(?![\w.])/i.exec(rest)
    if (number) {
      const value = Number(take(number[0].length))
      return () => value
    }
    throw new Error(
      `There is no ${kind} "${/^[^\s+*/()-]+|^./.exec(rest)![0]}".`
    )
  }

  const formula = sum()
  if (rest !== "") throw new Error(`"${rest}" does not belong there.`)
  return { valueOf: formula, uses }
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
      `(?<![\\w.])${name}(?=\\.(Voltage|Current|Power|Value)\\b)`,
      "g"
    ),
    () => to
  )
}
