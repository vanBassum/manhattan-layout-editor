/** From the lowest to the highest value that is in sight. */
export type Range = [from: number, to: number]

/** How values are spread over a length: evenly, or with every factor of ten as long as the next. */
const spread = (value: number, isLog: boolean) =>
  isLog ? Math.log10(value) : value
const gather = (position: number, isLog: boolean) =>
  isLog ? 10 ** position : position

/** Where a value is, from 0 at the start of the range to 1 at its end. */
export function positionOf(value: number, [from, to]: Range, isLog: boolean) {
  const start = spread(from, isLog)
  return (spread(value, isLog) - start) / (spread(to, isLog) - start)
}

/** The value at a position from 0 to 1. */
export function valueAt(position: number, [from, to]: Range, isLog: boolean) {
  const start = spread(from, isLog)
  return gather(start + position * (spread(to, isLog) - start), isLog)
}

/** Shows more, above 1, or less, with what is at the position staying there. */
export const zoomed = (
  range: Range,
  position: number,
  factor: number,
  isLog: boolean
): Range => [
  valueAt(position - position * factor, range, isLog),
  valueAt(position + (1 - position) * factor, range, isLog),
]

/** Moves by a part of its own length. */
export const shifted = (range: Range, by: number, isLog: boolean): Range => [
  valueAt(by, range, isLog),
  valueAt(1 + by, range, isLog),
]

/** Enough for double precision to still tell two pixels apart, and nothing beyond what it can hold. */
export const isUsable = ([from, to]: Range, isLog: boolean) =>
  Number.isFinite(from) &&
  Number.isFinite(to) &&
  to - from > 1e-9 * Math.max(Math.abs(from), Math.abs(to)) &&
  (!isLog || from > 0)

/**
 * A range that shows all of the values with some room around them.
 * @param least What a difference has to be to fill it.
 */
export function rangeOf(
  values: Iterable<number>,
  isLog: boolean,
  least = 1e-15
): Range {
  let low = Infinity
  let high = -Infinity
  for (const value of values) {
    if (!isLog || value > 0) {
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  }
  if (low > high) {
    return isLog ? [0.1, 10] : [0, 1]
  }
  if (isLog) {
    return [low / 1.5, high * 1.5]
  }
  // Small next to what does not change, such as the noise on a constant voltage, is no reason to fill the screen with it.
  const length = Math.max(high - low, 1e-6 * Math.abs(high), least)
  // A current or a distance that starts at 0 is easier to judge with that 0 in sight.
  const room = length * 0.05 + (length - (high - low)) / 2
  return [
    low >= 0 && low < length ? 0 : low - room,
    high <= 0 && -high < length ? 0 : high + room,
  ]
}

/**
 * The place of the value that is the nearest. Values that go up are searched in halves; others, such as those that a
 * reading had along a sweep, one by one. A value that is not a number is never the nearest.
 */
export function nearestIndex(
  values: number[],
  value: number,
  isLog: boolean
): number {
  const distance = (index: number) =>
    Math.abs(spread(values[index], isLog) - spread(value, isLog))
  if (!values.every((each, k) => k === 0 || each >= values[k - 1])) {
    let best = -1
    values.forEach((_, k) => {
      if (
        !Number.isNaN(distance(k)) &&
        (best < 0 || distance(k) < distance(best))
      ) {
        best = k
      }
    })
    return Math.max(best, 0)
  }
  let low = 0
  let high = values.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (values[middle] <= value) {
      low = middle
    } else {
      high = middle
    }
  }
  return distance(high) < distance(low) ? high : low
}
