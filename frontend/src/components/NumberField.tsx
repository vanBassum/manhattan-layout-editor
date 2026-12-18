import { ValueField } from "@/components/ValueField"
import { exactQuantity, hasPrefix, parseQuantity } from "@/components/quantity"

interface Props {
  label: string
  /** Null when there is none yet, or when it is chosen by itself: the placeholder then says what it is. */
  value: number | null
  /** Shown at the right in the field, such as "Hz", "Vpk", "°" or "". */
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
 * Every number that can be set. The unit stays at the right, in the field, and the value is written with the prefix
 * that makes it short, such as 4.7µ with F. A prefix can be typed, and the unit too: 20k, 20 kHz and 20000 are all the
 * same.
 */
export function NumberField({
  value,
  unit,
  accepts = () => true,
  onSet,
  onClear,
  ...props
}: Props) {
  const read = (text: string) => parseQuantity(text, unit)
  return (
    <ValueField
      {...props}
      unit={unit}
      value={value === null ? "" : written(value, unit)}
      accepts={(text) =>
        text === "" ? onClear !== undefined : isAccepted(read(text), accepts)
      }
      onSet={
        onSet && ((text) => (text === "" ? onClear?.() : onSet(read(text)!)))
      }
      onClear={onClear}
    />
  )
}

const isAccepted = (
  value: number | null,
  accepts: (value: number) => boolean
) => value !== null && accepts(value)

/** Voltages are mostly written without a prefix, as people do: 0.6 V and not 600 mV. */
function written(value: number, unit: string): string {
  if (!hasPrefix(unit) || unit === "V") {
    return `${Number(value.toPrecision(12))}`
  }
  return exactQuantity(value, unit).slice(0, -unit.length).replace(" ", "")
}
