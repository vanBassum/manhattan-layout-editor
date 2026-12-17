import type { ChartCurve, ChartX } from "@/chart/types"

/** The values of x that a curve has a value for. */
export const xOf = (curve: Pick<ChartCurve, "x">, x: ChartX) =>
  curve.x ?? x.values

/** All values of x of some curves together, each once, going up. */
export function allX(values: number[][]): number[] {
  const each = [...new Set(values)]
  return each.length === 1
    ? each[0]
    : [...new Set(each.flat())].sort((a, b) => a - b)
}

/**
 * The places of a curve among all values of x. Every value of it is one of those.
 * @param all Going up, as are those of the curve.
 */
export function placesIn(all: number[], own: number[]): number[] {
  if (own === all) {
    return own.map((_, k) => k)
  }
  let place = 0
  return own.map((value) => {
    while (all[place] < value) {
      place++
    }
    return place
  })
}
