import type { Range } from "@/chart/range"

/** The room around the curves, in pixels. */
export interface PlotBox {
  left: number
  right: number
  top: number
  bottom: number
}

export const boxOf = (scales: number): PlotBox => ({
  left: 68,
  right: scales > 1 ? 68 : 20,
  top: 14,
  bottom: 50,
})

/**
 * Where the lines of an axis come: at 1, 2 or 5 times a power of ten, or at the step that was asked for as long as that gives
 * lines to read: not when somebody looks much closer, or from much further away. Of several steps it is the first that gives
 * few enough. On a logarithmic
 * axis at every power of ten, and between them when there are only a few.
 */
export function ticksOf(
  [from, to]: Range,
  isLog: boolean,
  about: number,
  asked?: number | number[]
): number[] {
  if (isLog && to / from > 20) {
    const first = Math.ceil(Math.log10(from) - 1e-9)
    const last = Math.floor(Math.log10(to) + 1e-9)
    const every = Math.max(1, Math.ceil((last - first) / about))
    const between = last - first < 3 ? [1, 2, 5] : [1]
    const ticks: number[] = []
    for (let power = first - 1; power <= last; power += every) {
      ticks.push(...between.map((digit) => Number(`${digit}e${power}`)))
    }
    return ticks.filter((tick) => tick >= from && tick <= to)
  }
  const step = Array.isArray(asked)
    ? asked.find((each) => (to - from) / each <= about)
    : asked
  const steps = step ? (to - from) / step : 0
  const fits = steps >= 2 && steps <= 3 * about
  const size = step && fits ? step : stepOf((to - from) / about)
  const ticks: number[] = []
  for (
    let k = Math.ceil(from / size - 1e-9);
    k * size <= to + size * 1e-9;
    k++
  ) {
    ticks.push(Number((k * size).toPrecision(12)))
  }
  return ticks
}

/** The lines between the divisions of a raster, its sides too. */
export const rasterLines = ([from, to]: Range, divisions: number): number[] =>
  Array.from({ length: divisions + 1 }, (_, k) => {
    const value = from + (k * (to - from)) / divisions
    // What calculating adds next to nothing is nothing.
    return Math.abs(value) < (to - from) * 1e-9 ? 0 : value
  })

/** The lines between the powers of ten of a logarithmic axis, at 2 to 9 times each. None when they would lie too close. */
export function minorTicksOf([from, to]: Range, isLog: boolean): number[] {
  const decades = Math.log10(to / from)
  if (!isLog || !(decades > 1.3 && decades < 12)) {
    return []
  }
  const first = Math.floor(Math.log10(from))
  return Array.from({ length: Math.ceil(decades) + 1 }, (_, k) =>
    [2, 3, 4, 5, 6, 7, 8, 9].map((digit) => Number(`${digit}e${first + k}`))
  )
    .flat()
    .filter((tick) => tick >= from && tick <= to)
}

/** The first of 1, 2 and 5 times a power of ten that is large enough. */
export function stepOf(atLeast: number): number {
  const power = Math.floor(Math.log10(atLeast))
  const digit = [1, 2, 5, 10].find(
    (digit) => digit * 10 ** power >= atLeast * 0.9999
  )!
  return Number(`${digit}e${power}`)
}
