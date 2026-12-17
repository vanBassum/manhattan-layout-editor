import type { ChartX } from "@/chart/types"
import { hasPrefix, quantity } from "@/components/quantity"

/** Where the values on an axis have no unit behind them, it is in the title. */
export const axisTitle = ({ label, unit }: { label: string; unit: string }) =>
  hasPrefix(unit) || !unit ? label : `${label} (${unit})`

/** With as many digits as it takes to tell one line from the next. */
export const tickText = (value: number, unit: string) =>
  hasPrefix(unit) ? quantity(value, unit, 9) : `${Number(value.toPrecision(9))}`

type Axis = Pick<ChartX, "unit" | "zero">

/** The same along x, from where its zero is. */
export const xTickText = ({ unit, zero }: Axis, value: number) =>
  zero === undefined
    ? tickText(value, unit)
    : signed(Number((value - zero).toPrecision(6)), (far) =>
        tickText(far, unit)
      )

/** A value of x to read. */
export const xText = ({ unit, zero }: Axis, value: number, digits = 5) =>
  zero === undefined
    ? quantity(value, unit, digits)
    : signed(value - zero, (far) => quantity(far, unit, digits))

/** What is left of rounding reads as 0, and 0 has no sign. */
const signed = (value: number, text: (value: number) => string) => {
  const written = text(value)
  return value > 0 && parseFloat(written) ? `+${written}` : written
}
