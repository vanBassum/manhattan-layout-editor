import type { Suggestion } from "@/components/completion"

/** What a formula gives. */
export interface Outcome {
  /** Null with a problem, or as long as nothing is measured. */
  value: number | null
  /** What it is in, such as "Ω". Empty for a plain number, and when it is no formula. */
  unit: string
  /** Why it is no formula, or has no value. */
  problem: string | null
}

/** What there is to know for a field that can have a formula. */
export interface Formulas {
  /** What the formula can name. */
  names: Suggestion[]
  workOut: (formula: string) => Outcome
}

/** The names of what instruments have, such as "V1.Voltage", as the list shows them: under the instrument. */
export const suggestionsOf = (
  names: { name: string; detail: string }[]
): Suggestion[] =>
  names.map(({ name, detail }) => {
    const dot = name.lastIndexOf(".")
    return {
      text: name,
      group: name.slice(0, dot),
      name: name.slice(dot + 1),
      detail,
    }
  })
