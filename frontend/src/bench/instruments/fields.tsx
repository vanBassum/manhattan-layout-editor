import { useRef } from "react"

import type { Formulas } from "@/bench/instruments/formulas"
import { completeName, completeUnit } from "@/components/completion"
import { numberTextOf } from "@/components/numberText"
import { parseNumber, quantity } from "@/components/quantity"
import { SmartInput } from "@/components/SmartInput"
import { useNumberWheel } from "@/components/useNumberWheel"

/** A number that an instrument is set to, or with formulas what it follows from. The wheel changes a number. */
export function QuantityInput({
  label,
  value,
  unit,
  formula = "",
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
  formula?: string
  /** Left out when it can only be a number. */
  formulas?: Formulas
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
    if (typed === null) {
      return formulas ? formulas.workOut(text).problem : "This is no number."
    }
    return accepts(typed) ? null : `It has to be ${allowed}.`
  }
  function resultOf(text: string): string | null {
    if (!formulas || read(text) !== null) return null
    const { value } = formulas.workOut(text)
    return value === null ? null : `= ${quantity(value, unit)}`
  }
  return (
    <div ref={field} data-takes-wheel>
      <SmartInput
        label={label}
        value={formula === "" ? number : formula}
        unitOf={(text) => (parseNumber(text) === null ? "" : shown)}
        complete={(text, caret) => {
          const units = completeUnit(text, unit)
          return units.suggestions.length > 0 || !formulas
            ? units
            : completeName(text, caret, formulas.names)
        }}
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

/** One of a few, such as Voltage or Current, or a terminal of the schematic. */
export function OptionInput<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: {
    value: T
    name: string
    /** What choosing it does besides, such as "Swaps + and −". */
    hint?: string
  }[]
  /** Null when it cannot be changed. */
  onChange: ((value: T) => void) | null
}) {
  const named = (text: string) =>
    options.find(({ name }) => name === text) ??
    options.find(({ name }) => name.toLowerCase() === text.toLowerCase())
  return (
    <SmartInput
      label={label}
      value={options.find((option) => option.value === value)?.name ?? value}
      choices={options.map(({ name, hint }) => ({ text: name, detail: hint }))}
      problemOf={(text) =>
        named(text) ? null : `There is no "${text}" to choose.`
      }
      onSet={
        onChange &&
        ((text) => {
          const { value: next } = named(text)!
          // The same one in other letters is no change.
          if (next !== value) onChange(next)
        })
      }
    />
  )
}

/** Something to look at: what an instrument reads, or a formula with that. */
export function ReadingInput({
  label,
  value,
  unitOf,
  placeholder,
  formulas,
  onSet,
}: {
  label: string
  /** Empty when nothing is chosen. */
  value: string
  /** The unit of what this gives. */
  unitOf: (text: string) => string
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
      complete={(text, caret) => completeName(text, caret, formulas.names)}
      problemOf={(text) => outcomeOf(text)?.problem ?? null}
      resultOf={(text) => {
        const value = outcomeOf(text)?.value ?? null
        return value === null ? null : `= ${quantity(value, unitOf(text))}`
      }}
      onSet={onSet}
    />
  )
}
