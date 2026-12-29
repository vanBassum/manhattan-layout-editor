import { useRef } from "react"

import type { Formulas } from "@/bench/instruments/formulas"
import { unitNames } from "@/bench/instruments/units"
import {
  completeName,
  completeUnit,
  completeWhole,
  type Completion,
  type Suggestion,
} from "@/components/completion"
import { numberTextOf } from "@/components/numberText"
import { parseNumber, quantity } from "@/components/quantity"
import { SmartInput } from "@/components/SmartInput"
import { useNumberWheel } from "@/components/useNumberWheel"

/** The unit of the number at the caret, those that bring the formula in the unit of the field first, or else a name. */
function completeFormula(
  text: string,
  caret: number,
  unit: string,
  { names, workOut }: Formulas
): Completion {
  const { from, to, suggestions } = completeUnit(text, caret, unit, unitNames)
  if (suggestions.length === 0) return completeName(text, caret, names)
  const fits = (number: Suggestion) =>
    workOut(text.slice(0, from) + number.text).unit === unit
  return {
    from,
    to,
    suggestions: [
      ...suggestions.filter(fits),
      ...suggestions.filter((number) => !fits(number)),
    ],
  }
}

/** A number that an instrument is set to, or the formula that it follows from. The wheel changes a number. */
export function QuantityInput({
  label,
  value,
  unit,
  formula,
  formulas,
  accepts = () => true,
  allowed,
  isUnsaved,
  onSet,
}: {
  label: string
  /** Does not count with a formula. */
  value: number
  unit: string
  /** Empty: it is the number itself. */
  formula: string
  formulas: Formulas
  accepts?: (value: number) => boolean
  /** What it accepts, to go on after "It has to be", such as "from −55 to 175 °C". */
  allowed?: string
  isUnsaved?: boolean
  /** The formula is empty for a number. The value stays as it is with a formula. */
  onSet: ((value: number, formula: string) => void) | null
}) {
  const { number, unit: shown, read } = numberTextOf(value, unit)
  const field = useRef<HTMLDivElement>(null)
  useNumberWheel(
    field,
    formula === "" ? value : null,
    accepts,
    onSet && ((value) => onSet(value, ""))
  )

  function problemOf(text: string): string | null {
    if (text === "") return "Fill in a value."
    const typed = read(text)
    if (typed === null) return formulas.workOut(text).problem
    return accepts(typed) ? null : `It has to be ${allowed}.`
  }
  function resultOf(text: string): string | null {
    if (read(text) !== null) return null
    const { value } = formulas.workOut(text)
    return value === null ? null : `= ${quantity(value, unit)}`
  }
  return (
    <div ref={field} data-takes-wheel>
      <SmartInput
        label={label}
        value={formula === "" ? number : formula}
        unitOf={(text) => (parseNumber(text) === null ? "" : shown)}
        complete={(text, caret) => completeFormula(text, caret, unit, formulas)}
        problemOf={problemOf}
        resultOf={resultOf}
        isUnsaved={isUnsaved}
        onSet={
          onSet &&
          ((text) => {
            const typed = read(text)
            if (typed === null) onSet(value, text)
            else onSet(typed, "")
          })
        }
      />
    </div>
  )
}

/** A terminal of the schematic, by its name, whatever the case it is typed in. */
export function TerminalInput({
  label,
  value,
  terminals,
  onSet,
}: {
  label: string
  value: string
  /** With what choosing one does besides, such as "Swaps + and −". */
  terminals: Suggestion[]
  /** Null when it cannot be changed. */
  onSet: ((terminal: string) => void) | null
}) {
  const named = (typed: string) =>
    (
      terminals.find(({ text }) => text === typed) ??
      terminals.find(({ text }) => text.toLowerCase() === typed.toLowerCase())
    )?.text
  return (
    <SmartInput
      label={label}
      value={value}
      complete={(text) => completeWhole(text, value, terminals)}
      problemOf={(text) =>
        named(text) ? null : `There is no terminal "${text}".`
      }
      onSet={
        onSet &&
        ((text) => {
          const terminal = named(text)!
          // The same one in other letters is no change.
          if (terminal !== value) onSet(terminal)
        })
      }
    />
  )
}

/** Something to look at: what an instrument reads, or a formula with that. */
export function ReadingInput({
  label,
  value,
  placeholder,
  formulas,
  onSet,
}: {
  label: string
  /** Empty when nothing is chosen. */
  value: string
  placeholder: string
  formulas: Formulas
  onSet: ((text: string) => void) | null
}) {
  const outcomeOf = (text: string) =>
    text === "" ? null : formulas.workOut(text)
  return (
    <SmartInput
      label={label}
      value={value}
      placeholder={placeholder}
      complete={(text, caret) => completeFormula(text, caret, "", formulas)}
      problemOf={(text) => outcomeOf(text)?.problem ?? null}
      resultOf={(text) => {
        const outcome = outcomeOf(text)
        return outcome === null || outcome.value === null
          ? null
          : `= ${quantity(outcome.value, outcome.unit)}`
      }}
      onSet={onSet}
    />
  )
}
