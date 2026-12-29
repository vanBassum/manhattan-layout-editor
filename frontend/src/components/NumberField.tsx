import { useRef } from "react"

import { stopsOf, useScrollResolution } from "@/components/scrollResolution"
import { useWheel } from "@/components/useWheel"
import { ValueField } from "@/components/ValueField"
import {
  exactQuantity,
  hasPrefix,
  oneStep,
  parseNumber,
  parseQuantity,
  quantity,
} from "@/components/quantity"

/** For a number that can follow from a formula as well. */
export interface FormulaInput {
  /** Empty while it is a number by itself. */
  text: string
  /** Why this formula has no value. Null when it has. */
  problemOf: (text: string) => string | null
  onSet: ((text: string) => void) | null
}

interface Props {
  label: string
  /** Null when there is none yet, or when it is chosen by itself: the placeholder then says what it is. */
  value: number | null
  /** With it, what is no number is taken as a formula. The value is then what that gives. */
  formula?: FormulaInput
  /** Such as "Hz", "V", "Vpk", "°" or "". */
  unit: string
  placeholder?: string
  isUnsaved: boolean
  /** Whether this number can be the value. */
  accepts?: (value: number) => boolean
  onSet: ((value: number) => void) | null
  /** Back to what is chosen by itself. */
  onClear?: () => void
}

/** How far the wheel goes for one step, in pixels: one notch of a mouse. */
const notch = 100

/** Within this, in ms, the wheel goes on from its last step: the value itself can come back later than the next one. */
const sameTurn = 500

/**
 * Every number that can be set. The unit stays at the right, in the field, with the prefix that makes the number short:
 * 1 with kHz, 500 with mV. A number alone is in that unit; with a prefix or a unit it is what it says, so 20k, 20 kHz
 * and 500 mV can always be typed. The wheel over the field changes it too, as fine as the scroll
 * resolution says. In place of a number there can be a formula, whose value then stands at the right.
 */
export function NumberField({
  value,
  formula,
  unit,
  accepts = () => true,
  onSet,
  onClear,
  ...props
}: Props) {
  const { number, shown, scale } = writtenOf(value, unit)
  const read = (text: string) => {
    const bare = parseNumber(text)
    return bare !== null
      ? Number((bare * scale).toPrecision(12))
      : (parseQuantity(text, unit) ?? parseQuantity(text, baseOf(unit).base))
  }

  const hasFormula = formula !== undefined && formula.text !== ""
  const problemOf = (text: string) =>
    !formula || text === "" || read(text) !== null
      ? null
      : formula.problemOf(text)
  const accepted = (text: string) => {
    if (text === "") return onClear !== undefined
    const typed = read(text)
    return typed === null
      ? formula !== undefined && problemOf(text) === null
      : accepts(typed)
  }
  const set = (text: string) => {
    if (text === "") return onClear?.()
    const typed = read(text)
    return typed === null ? formula?.onSet?.(text) : onSet?.(typed)
  }
  /** A number is in the unit that is shown; a formula reckons in the unit without a prefix. */
  const unitOf = (text: string) => {
    if (hasFormula && text === formula.text) {
      return value === null ? "" : `= ${quantity(value, unit)}`
    }
    return formula && read(text) === null ? unit : shown
  }

  const element = useRef<HTMLDivElement>(null)
  const [resolution] = useScrollResolution()
  const turn = useRef({ pixels: 0, to: 0, at: -Infinity })
  useWheel(element, (_, turned) => {
    if (!onSet || value === null || hasFormula) return
    const now = performance.now()
    const { pixels, to, at } = turn.current
    const isSameTurn = now - at < sameTurn
    const total = (isSameTurn ? pixels : 0) + turned
    const from = isSameTurn ? to : value
    if (Math.abs(total) < notch) {
      turn.current = { pixels: total, to: from, at: now }
      return
    }
    const next = nextOf(from, total < 0 ? 1 : -1, stopsOf(resolution), accepts)
    turn.current = { pixels: 0, to: next ?? from, at: now }
    if (next !== null) onSet(next)
  })

  return (
    <div ref={element} data-takes-wheel>
      <ValueField
        {...props}
        unit={unitOf}
        value={hasFormula ? formula.text : number}
        accepts={accepted}
        problemOf={problemOf}
        onSet={onSet && set}
        onClear={onClear}
      />
    </div>
  )
}

/** The next stop that can be the value, within a decade: a whole number goes from 2 to 3, past 2.2. Null without one. */
function nextOf(
  from: number,
  direction: 1 | -1,
  stops: readonly number[],
  accepts: (value: number) => boolean
): number | null {
  let next = from
  for (let k = 0; k < stops.length; k++) {
    next = oneStep(next, direction, stops)
    if (accepts(next)) return next
  }
  return null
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
