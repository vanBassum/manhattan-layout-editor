import { useRef } from "react"

import { numberTextOf } from "@/components/numberText"
import { useNumberWheel } from "@/components/useNumberWheel"
import { ValueField } from "@/components/ValueField"

interface Props {
  label: string
  /** Null when there is none yet, or when it is chosen by itself: the placeholder then says what it is. */
  value: number | null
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

/**
 * Every number that can be set outside the bench. The unit stays at the right, in the field, with the prefix that makes
 * the number short: 1 with kHz, 500 with mV. The wheel over the field changes it too.
 */
export function NumberField({
  value,
  unit,
  accepts = () => true,
  onSet,
  onClear,
  ...props
}: Props) {
  const { number, unit: shown, read } = numberTextOf(value, unit)
  const field = useRef<HTMLDivElement>(null)
  useNumberWheel(field, value, accepts, onSet)

  return (
    <div ref={field} data-takes-wheel>
      <ValueField
        {...props}
        unit={shown}
        value={number}
        accepts={(text) => {
          if (text === "") return onClear !== undefined
          const typed = read(text)
          return typed !== null && accepts(typed)
        }}
        onSet={
          onSet && ((text) => (text === "" ? onClear?.() : onSet(read(text)!)))
        }
        onClear={onClear}
      />
    </div>
  )
}
