import type { ChartX } from "@/chart/types"
import { hasPrefix, quantity } from "@/components/quantity"

/** Where the values on an axis have no unit behind them, it is in the title. */
export const axisTitle = ({ label, unit }: { label: string; unit: string }) =>
  hasPrefix(unit) || !unit ? label : `${label} (${unit})`

export const tickText = (value: number, unit: string) =>
  hasPrefix(unit) ? quantity(value, unit) : `${Number(value.toPrecision(6))}`

/** A value of x to read. What somebody swept has short values; a frequency between two decades has not. */
export const xText = ({ unit }: Pick<ChartX, "unit">, value: number) =>
  unit === "Hz"
    ? quantity(value, unit)
    : `${Number(value.toPrecision(12))} ${unit}`
