import { positionOf, rangeOf, type Range } from "@/chart/range"

/** A small picture of a curve needs no more; it is as wide as there is room. */
export const stripSize = { width: 1000, height: 40 }

/** A curve from its lowest to its highest, as the path of an SVG. */
export function pathOf(
  seconds: number[],
  values: (number | null)[],
  across: Range
) {
  const up = rangeOf(
    values.filter((value) => value !== null),
    false
  )
  return values
    .map((value, k) =>
      value === null
        ? ""
        : `${values[k - 1] == null ? "M" : "L"}${(
            positionOf(seconds[k], across, false) * stripSize.width
          ).toFixed(1)} ${(
            (1 - positionOf(value, up, false)) *
            stripSize.height
          ).toFixed(1)}`
    )
    .join("")
}
