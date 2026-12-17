import type {
  SpectrumData,
  SpectrumStretch,
} from "@/viewer/simulation/transient/spectrum/spectrum"

/** The window function needs no fewer. The backend refuses them too. */
const leastPeriods = 4

export type Grip = "from" | "to" | "both"

/** A stretch of whole periods, counted back from the end of the measurement. */
export interface Window {
  periods: number
  /** How many periods before the end of the measurement it ends. */
  before: number
}

export interface Room {
  period: number
  stop: number
  /** How many periods fit in it. */
  most: number
}

/** Null when no signal repeats: then there are no periods to choose. */
export function roomOf(
  { from, to, periods, earliest }: SpectrumStretch,
  stop: number
): Room | null {
  if (!periods) {
    return null
  }
  const period = (to - from) / periods
  return { period, stop, most: Math.floor((stop - earliest) / period + 1e-6) }
}

/** The nearest one that ends a whole number of periods before the end. */
export const windowOf = (
  { periods, to }: SpectrumStretch,
  { period, stop }: Room
): Window => ({
  periods: periods ?? leastPeriods,
  before: Math.round((stop - to) / period),
})

export const endsOf = (
  { periods, before }: Window,
  { period, stop }: Room
): [from: number, to: number] => [
  stop - (before + periods) * period,
  stop - before * period,
]

/** Moved by so many periods. It never gets too short, and never leaves the measurement. */
export function moved(
  { periods, before }: Window,
  grip: Grip,
  by: number,
  { most }: Room
): Window {
  const between = (value: number, low: number, high: number) =>
    Math.min(high, Math.max(low, value))
  switch (grip) {
    case "from":
      return {
        periods: between(periods - by, leastPeriods, most - before),
        before,
      }
    case "to": {
      const next = between(before - by, 0, before + periods - leastPeriods)
      return { periods: periods + before - next, before: next }
    }
    case "both":
      return { periods, before: between(before - by, 0, most - periods) }
  }
}

/** As the design has it. At the end of the measurement it stays there, also with another Stop. */
export const settingsOf = (
  window: Window,
  room: Room
): Pick<SpectrumData, "periods" | "endsAt"> => ({
  periods: window.periods,
  endsAt:
    window.before === 0
      ? null
      : Number(endsOf(window, room)[1].toPrecision(12)),
})
