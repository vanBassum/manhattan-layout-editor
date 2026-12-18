import { quantity } from "@/components/quantity"
import { xText } from "@/chart/ticks"
import type { ChartLimit, ChartX } from "@/chart/types"

/** The size of a flag, in pixels. */
export const flag = { height: 24, lane: 29 }

/** Of a flag, about. */
const widthOf = (text: string) => 34 + text.length * 6.6

/** More below each other would cover the curves. Then only the line is left. */
const maxLanes = 4

/** Where something starts to be too much, or ends when it is too much from the start. In pixels from the left. */
export interface LimitFlag {
  key: string
  text: string
  about: string
  left: number
  /** Null when there is no room for the flag. */
  flag: { left: number; width: number; lane: number } | null
  /** To say on the axis. Null when it would be over another one. */
  x: string | null
}

export interface PlacedLimits {
  areas: { left: number; width: number }[]
  flags: LimitFlag[]
  /** Where the values on the axis are, in pixels from the left. */
  said: [from: number, to: number][]
}

/** Whether a value has room along the axis, beside those that the limits have there. */
export const hasRoom = (
  text: string,
  left: number,
  said: PlacedLimits["said"]
) => {
  const half = text.length * 3.5
  return !said.some(([from, to]) => left + half > from && left - half < to)
}

/** Those that count: with a row that stands out only those of that. */
export const limitsOf = (limits: ChartLimit[], row: string | null) =>
  row === null ? limits : limits.filter((limit) => limit.row === row)

/**
 * The first and last of every run of values that one of the ranges is over.
 * @param apart How far the next one can begin after the last one, and still go on from it.
 */
function runsOf(ranges: { from: number; to: number }[], apart: number) {
  const runs: { from: number; to: number }[] = []
  for (const { from, to } of [...ranges].sort((a, b) => a.from - b.from)) {
    const last = runs.at(-1)
    if (last && from <= last.to + apart) {
      last.to = Math.max(last.to, to)
    } else {
      runs.push({ from, to })
    }
  }
  return runs
}

/** Where it is too much for anything, and from where on for what. The same limit of several rows has one flag. */
export function placesOfLimits(
  limits: ChartLimit[],
  x: ChartX,
  leftOf: (value: number) => number,
  width: number
): PlacedLimits {
  const isInside = (left: number) => left >= -0.5 && left <= width + 0.5
  const last = x.values.length - 1
  // Values of the axis go on from each other by their place, and others only when they are the same.
  const hasOwnX = limits.some((limit) => limit.x)
  const apart = hasOwnX ? 0 : 1
  // Values of x of its own can go down, as those of a reading along a sweep.
  const spans = limits.map((limit) => {
    const [from, to] = [limit.from, limit.to].map(
      (place) => limit.x?.[place] ?? place
    )
    return { limit, from: Math.min(from, to), to: Math.max(from, to) }
  })
  const valueAt = (place: number) => (hasOwnX ? place : x.values[place])
  const [begin, end] = hasOwnX ? [x.values[0], x.values[last]] : [0, last]

  // What is in the same pixel is the same area.
  const areas = runsOf(
    runsOf(spans, apart).map(({ from, to }) => ({
      from: leftOf(valueAt(from)),
      to: leftOf(valueAt(to)),
    })),
    1
  ).flatMap(({ from, to }) =>
    to < 0 || from > width
      ? []
      : [
          {
            left: Math.max(0, from),
            // Also to be seen when it is only one value.
            width: Math.max(2, Math.min(width, to) - Math.max(0, from)),
          },
        ]
  )

  const names = [...new Set(limits.map(({ name }) => name))]
  const starts = names
    .flatMap((name) => {
      const own = spans.filter(({ limit }) => limit.name === name)
      let free = -Infinity
      return runsOf(own, apart).flatMap(({ from, to }) => {
        const place = from <= begin && to < end ? to : from
        const at = own.find((span) => span.from <= place && place <= span.to)!
        const { uses, unit, about } = at.limit
        const use = hasOwnX ? uses[0] : uses[place - at.from]
        const left = leftOf(valueAt(place))
        const text = `${name} · ${quantity(use.allowed, unit)}`
        const wide = widthOf(text)
        const middle = Math.min(Math.max(left, wide / 2), width - wide / 2)
        // Again and again after each other: the areas show that, and one flag says it.
        if (hasOwnX && (!isInside(left) || middle < free)) {
          return []
        }
        free = middle + wide + 5
        return [{ key: `${name} ${place}`, text, about, place, left }]
      })
    })
    .filter(({ left }) => isInside(left))
    .sort((a, b) => a.left - b.left)

  const ends: number[] = []
  const said: [number, number][] = []
  const flags = starts.map(({ key, text, about, place, left }): LimitFlag => {
    const wide = Math.min(width, widthOf(text))
    const start = Math.min(Math.max(0, left - wide / 2), width - wide)
    const free = ends.findIndex((end) => end + 4 <= start)
    const lane = free >= 0 ? free : ends.length
    const value = xText(x, valueAt(place), 3)
    const half = (value.length * 7) / 2 + 4
    const isSaid = left - half > (said.at(-1)?.[1] ?? -Infinity)
    if (lane < maxLanes) {
      ends[lane] = start + wide
    }
    if (isSaid) {
      said.push([left - half, left + half])
    }
    return {
      key,
      text,
      about,
      left,
      flag: lane < maxLanes ? { left: start, width: wide, lane } : null,
      x: isSaid ? value : null,
    }
  })
  return { areas, flags, said }
}
