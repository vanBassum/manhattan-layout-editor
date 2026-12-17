import { quantity } from "@/components/quantity"

/** A percentage or a temperature is never written as "20 m%", so there the unit is in the title of the axis. */
const hasPrefix = (unit: string) =>
  ["V", "A", "W", "Ω", "Hz", "s"].includes(unit)

export const axisTitle = ({ label, unit }: { label: string; unit: string }) =>
  hasPrefix(unit) || !unit ? label : `${label} (${unit})`

export const tickText = (value: number, unit: string) =>
  hasPrefix(unit) ? quantity(value, unit) : `${Number(value.toPrecision(6))}`
