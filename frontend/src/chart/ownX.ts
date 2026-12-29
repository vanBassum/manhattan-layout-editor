import type { ChartCurve, ChartX } from "@/chart/types"

/** The values of x that a curve has a value for. */
export const xOf = (curve: Pick<ChartCurve, "x">, x: ChartX) =>
  curve.x ?? x.values
