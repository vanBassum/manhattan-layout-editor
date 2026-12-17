import { positionOf } from "@/chart/range"
import type { Sight } from "@/chart/sight"
import type { ChartCallout, ChartCurve } from "@/chart/types"

/** More names do not fit. Then only those of the curves that light up have one. */
const maxNamed = 6

export interface PlacedCallout {
  callout: ChartCallout
  curve: ChartCurve
  /** From 0 at the left to 1 at the right. Null for a level, that goes all along. */
  across: number | null
  /** From 0 at the bottom to 1 at the top. */
  up: number
}

/** Where the callouts are that are in sight. */
export function placesOf(
  callouts: ChartCallout[],
  curves: ChartCurve[],
  sight: Sight
): PlacedCallout[] {
  return callouts.flatMap((callout) => {
    const curve = curves.find(({ id }) => id === callout.curve)
    if (!curve) {
      return []
    }
    const { range, isLog } = sight.y[curve.scale]
    const across =
      callout.x === undefined
        ? null
        : positionOf(callout.x, sight.x.range, sight.x.isLog)
    const up =
      isLog && callout.y <= 0 ? -1 : positionOf(callout.y, range, isLog)
    const isInSight = (place: number) => place >= 0 && place <= 1
    return isInSight(up) && (across === null || isInSight(across))
      ? [{ callout, curve, across, up }]
      : []
  })
}

export const areAllNamed = (callouts: ChartCallout[]) =>
  callouts.length <= maxNamed
