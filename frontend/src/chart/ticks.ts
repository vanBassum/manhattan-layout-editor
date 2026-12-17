import type { ChartX } from "@/chart/types"
import { hasPrefix, preciseQuantity, quantity } from "@/components/quantity"

/** Where the values on an axis have no unit behind them, it is in the title. */
export const axisTitle = ({ label, unit }: { label: string; unit: string }) =>
  hasPrefix(unit) || !unit ? label : `${label} (${unit})`

/** With as many digits as it takes to tell one line from the next. */
export const tickText = (value: number, unit: string) =>
  hasPrefix(unit) ? quantity(value, unit, 6) : `${Number(value.toPrecision(6))}`

/** A value of x to read. */
export const xText = ({ unit }: Pick<ChartX, "unit">, value: number) =>
  preciseQuantity(value, unit)
