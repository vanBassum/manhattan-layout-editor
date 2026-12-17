import { stepOf } from "@/chart/layout"
import type { Range } from "@/chart/range"
import type { ChartCurve, ChartRaster, ChartScale } from "@/chart/types"

/** The screen of an oscilloscope. */
export const raster: ChartRaster = { across: 10, down: 8 }

/** What somebody moves by hand stops at this part of a division, so that it is a number to read. */
const stops = 25

/**
 * How somebody looks at a measurement over the time. It is of the browser and never of the design: nothing here changes what
 * is simulated.
 */
export interface ScopeSettings {
  /** In s. Null: what fits the measurement. */
  perDivision: number | null
  /** What is in the middle of the screen, in s from the trigger. Null: the trigger, or as close to it as makes sense. */
  position: number | null
  trigger: Trigger
}

export interface Trigger {
  /** The reading that it looks at. Null: the first channel. */
  source: string | null
  /** Then the time is from the start of the simulation. */
  isOff: boolean
  isRising: boolean
  /** Null: halfway. */
  level: number | null
}

export const atFirst: ScopeSettings = {
  perDivision: null,
  position: null,
  trigger: { source: null, isOff: false, isRising: true, level: null },
}

/** A moment at which a curve goes through a level, in s, and how far the two steps around it are from each other. */
export interface Crossing {
  at: number
  within: number
}

/** The one that is the closest to a moment. Null when it never goes through the level in that direction. */
export function crossingNear(
  seconds: number[],
  values: (number | null)[],
  level: number,
  isRising: boolean,
  near: number
): Crossing | null {
  let best: Crossing | null = null
  for (let k = 1; k < values.length; k++) {
    const [from, to] = [values[k - 1], values[k]]
    if (
      from === null ||
      to === null ||
      !(isRising ? from < level && to >= level : from > level && to <= level)
    ) {
      continue
    }
    const within = seconds[k] - seconds[k - 1]
    const at = seconds[k - 1] + (within * (level - from)) / (to - from)
    if (best && Math.abs(at - near) >= Math.abs(best.at - near)) {
      // They go up, so from here on it only gets further away.
      break
    }
    best = { at, within }
  }
  return best
}

/** The next one of 1, 2, 5, 10 and so on, also from one that is none of them. */
export const stepAfter = (step: number) => stepOf(step * 1.001)
export const stepBefore = (step: number) => stepOf(step / 2.6)

/** From a screen with a ten-thousandth of the measurement to one on which it is a tenth of the width. */
export const timeSteps = (length: number) => {
  const steps = [stepOf(length / 1e5)]
  while (steps[steps.length - 1] < length) {
    steps.push(stepAfter(steps[steps.length - 1]))
  }
  return steps
}

/** What is on the screen, with what nobody set filled in. */
export interface Sight {
  perDivision: number
  /** In s from the zero. */
  position: number
  range: Range
}

/**
 * @param zero When the trigger is, or else 0. In s from the start of the simulation.
 * @param span All of the measurement.
 */
export function sightOf(
  settings: Pick<ScopeSettings, "perDivision" | "position">,
  zero: number,
  [start, stop]: Range
): Sight {
  const at = (perDivision: number, position: number): Sight => {
    const half = (raster.across / 2) * perDivision
    const middle = zero + position
    return { perDivision, position, range: [middle - half, middle + half] }
  }
  const chosen =
    settings.perDivision ??
    // The largest that has the measurement on all of the screen.
    stepBefore(stepOf(((stop - start) / raster.across) * 1.001))
  if (settings.position !== null) {
    const sight = at(chosen, settings.position)
    // Of another measurement there would be nothing to see.
    if (sight.range[0] < stop && sight.range[1] > start) {
      return sight
    }
  }
  const half = (raster.across / 2) * chosen
  const middle =
    2 * half >= stop - start
      ? (start + stop) / 2
      : Math.min(Math.max(zero, start + half), stop - half)
  return at(chosen, snapped(middle - zero, chosen))
}

/** To fit everything, also those between 1, 2 and 5: else half of the screen can stay empty. */
const fitting = [1, 1.5, 2, 3, 4, 5, 6, 8]

/** Everything in sight. */
export const fitted = (
  zero: number,
  [start, stop]: Range
): Pick<ScopeSettings, "perDivision" | "position"> => {
  const least = (stop - start) / raster.across
  const power = Math.floor(Math.log10(least))
  for (const digits of [...fitting, ...fitting.map((digits) => digits * 10)]) {
    const perDivision = Number((digits * 10 ** power).toPrecision(3))
    // The trigger is on a line of the screen, so that what stands along it are whole divisions.
    const position =
      Math.round(((start + stop) / 2 - zero) / perDivision) * perDivision
    const half = (raster.across / 2) * perDivision
    const room = perDivision / 1000
    if (
      zero + position - half <= start + room &&
      zero + position + half >= stop - room
    ) {
      return { perDivision, position: snapped(position, perDivision) }
    }
  }
  return { perDivision: stop - start, position: 0 }
}

/** On a place where it reads easily. */
export const snapped = (value: number, perDivision: number) =>
  Number(
    (
      (Math.round((value / perDivision) * stops) * perDivision) /
      stops
    ).toPrecision(9)
  ) || 0

/**
 * Every scale with its 0, or its offset, in the middle of the screen. A scale that nobody set gets the finest division on
 * which its curves fit. Only when they are far away from 0 and close together, what is in the middle is another value.
 */
export function onRaster(
  scales: ChartScale[],
  curves: ChartCurve[]
): (ChartScale & { range: Range; step: number })[] {
  const half = raster.down / 2
  return scales.map((scale) => {
    if (scale.range) {
      // The offset is at the bottom of that one.
      const step = scale.step as number
      const offset = scale.range[0]
      return {
        ...scale,
        step,
        range: [offset - half * step, offset + half * step],
      }
    }
    let [low, high] = [Infinity, -Infinity]
    for (const curve of curves) {
      if (curve.scale === scale.id) {
        for (const value of curve.values) {
          if (value !== null) {
            low = Math.min(low, value)
            high = Math.max(high, value)
          }
        }
      }
    }
    if (low > high) {
      return { ...scale, step: 1, range: [-half, half] }
    }
    const around0 = Math.max(Math.abs(low), Math.abs(high)) || half
    // What is hardly a difference next to the value itself does not fill the screen.
    const apart = Math.max(high - low, around0 * 1e-4)
    const [wide, close] = [stepOf(around0 / half), stepOf(apart / (half + 2))]
    const isFar = close <= wide / 10
    const step = isFar ? close : wide
    const middle = isFar
      ? Number((Math.round((low + high) / 2 / step) * step).toPrecision(9))
      : 0
    return {
      ...scale,
      step,
      range: [middle - half * step, middle + half * step],
    }
  })
}
