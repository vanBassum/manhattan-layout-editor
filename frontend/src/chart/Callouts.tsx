import { cn } from "cn"

import { areAllNamed, placesOf } from "@/chart/calloutPlaces"
import type { PlotBox } from "@/chart/layout"
import type { Sight } from "@/chart/sight"
import { groupOf, type ChartCallout, type ChartCurve } from "@/chart/types"

interface Props {
  callouts: ChartCallout[]
  /** Also when there are many. */
  hasNames?: boolean
  isSmall?: boolean
  curves: ChartCurve[]
  sight: Sight
  box: PlotBox
  plot: { width: number; height: number }
  /** The group of curves that stands out. Null: all of them. */
  lit: string | null
}

const nameLook =
  "absolute rounded bg-card/85 px-1 text-[11px] leading-4 font-medium whitespace-nowrap tabular-nums"

/** Places on the curves that have a name, and levels that those are compared with. */
export function Callouts({
  callouts,
  hasNames = areAllNamed(callouts),
  isSmall = false,
  curves,
  sight,
  box,
  plot,
  lit,
}: Props) {
  return placesOf(callouts, curves, sight)
    .filter(({ curve }) => lit === null || groupOf(curve) === lit)
    .map(({ callout, curve, across, up }) => {
      const top = box.top + (1 - up) * plot.height
      const name = (hasNames || lit !== null) && callout.text
      const key = `${callout.curve} ${callout.x} ${callout.text}`
      if (across === null) {
        return (
          <div
            key={key}
            data-callout
            className="pointer-events-none absolute border-t border-dashed"
            style={{
              left: box.left,
              top,
              width: plot.width,
              borderColor: curve.color,
            }}
          >
            {name && (
              // Above its line, where there is room for that.
              <span
                className={nameLook}
                style={
                  top - box.top > 20
                    ? { left: 8, bottom: 3 }
                    : { left: 8, top: 3 }
                }
              >
                {name}
              </span>
            )}
          </div>
        )
      }
      return (
        <div
          key={key}
          data-callout
          className={cn(
            "pointer-events-none absolute -translate-1/2 rotate-45 bg-card",
            isSmall ? "size-[7px] border-[1.5px]" : "size-2.5 border-2"
          )}
          style={{
            left: box.left + across * plot.width,
            top,
            borderColor: curve.color,
          }}
        >
          {name && (
            <span className="absolute inset-0 -rotate-45">
              {/* To the middle, so that it never leaves the chart. */}
              <span
                className={nameLook}
                style={
                  across < 0.5 ? { left: 12, top: 4 } : { right: 12, top: 4 }
                }
              >
                {name}
              </span>
            </span>
          )}
        </div>
      )
    })
}
