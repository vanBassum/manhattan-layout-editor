import { ValueField } from "@/viewer/panel/ValueField"
import { parseNumber } from "@/viewer/simulation/quantity"

interface Props {
  label: string
  /** Null when there is none yet. */
  value: number | null
  unit: string
  isUnsaved: boolean
  onSet: ((value: number) => void) | null
}

export function NumberField({ value, onSet, ...props }: Props) {
  return (
    <ValueField
      {...props}
      value={value === null ? "" : `${value}`}
      accepts={(text) => parseNumber(text) !== null}
      onSet={onSet && ((text) => onSet(parseNumber(text)!))}
    />
  )
}
