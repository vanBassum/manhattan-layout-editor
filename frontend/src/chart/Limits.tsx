import { TriangleAlert } from "lucide-react"

import type { PlotBox } from "@/chart/layout"
import { flag as flagSize, type PlacedLimits } from "@/chart/limitPlaces"
import type { ChartLimit } from "@/chart/types"
import { percentage, usedOf } from "@/components/quantity"

interface Props {
  placed: PlacedLimits
  box: PlotBox
  plot: { width: number; height: number }
}

/** Behind the curves: where something gets more than it can take. */
export function LimitAreas({ placed: { areas }, box, plot }: Props) {
  return areas.map(({ left, width }) => (
    <div
      key={left}
      data-limit-area
      className="limit-area absolute"
      style={{
        left: box.left + left,
        width,
        top: box.top,
        height: plot.height,
      }}
    />
  ))
}

/** In front of them: from where on, and what it is about. */
export function LimitFlags({ placed: { flags }, box, plot }: Props) {
  return flags.map(({ key, text, about, left, flag, x }) => (
    <div key={key} data-limit>
      <div
        title={about}
        className="absolute -translate-x-1/2 border-l border-dashed border-warning-line"
        style={{ left: box.left + left, top: box.top, height: plot.height }}
      />
      {flag && (
        <div
          title={about}
          className="absolute flex items-center justify-center gap-1.5 rounded-md border border-warning-line bg-card text-[11px] font-semibold whitespace-nowrap tabular-nums"
          style={{
            left: box.left + flag.left,
            width: flag.width,
            top: box.top + 6 + flag.lane * flagSize.lane,
            height: flagSize.height,
          }}
        >
          <TriangleAlert aria-hidden className="size-3.5 text-warning" />
          {text}
        </div>
      )}
      {x && (
        <span
          className="absolute -translate-x-1/2 text-[11px] leading-4 font-semibold whitespace-nowrap tabular-nums"
          style={{ left: box.left + left, top: box.top + plot.height + 7 }}
        >
          {x}
        </span>
      )}
    </div>
  ))
}

/** More does not read at a glance. */
const maxRead = 5

/** What is too much at one value of x. */
export function LimitTable({
  limits,
  indexOf,
}: {
  limits: ChartLimit[]
  /** The place of the value of x in those that a limit counts in. Below 0 when it is not there. */
  indexOf: (limit: ChartLimit) => number
}) {
  const here = limits
    .map((limit) => ({ ...limit, index: indexOf(limit) }))
    .filter(({ from, to, index }) => from <= index && index <= to)
  if (here.length === 0) {
    return null
  }
  return (
    <div className="mt-1.5 border-t pt-1.5">
      <p className="flex items-center gap-1.5 pb-0.5 font-medium">
        <TriangleAlert aria-hidden className="size-3.5 text-warning" />
        Limits at cursor
      </p>
      <table className="w-full tabular-nums">
        <tbody>
          {here
            .slice(0, maxRead)
            .map(({ name, row, unit, from, uses, index }) => {
              const { actual, allowed } = uses[index - from]
              return (
                <tr key={`${name} ${row}`}>
                  <th className="text-left font-normal">{name}</th>
                  <td className="pl-3 whitespace-nowrap">
                    {usedOf(actual, allowed, unit)}
                  </td>
                  <td className="pl-3 text-right font-semibold whitespace-nowrap text-warning">
                    {allowed > 0 && percentage(actual / allowed)}
                  </td>
                </tr>
              )
            })}
        </tbody>
      </table>
      {here.length > maxRead && (
        <p className="pt-0.5 text-muted-foreground">
          {here.length - maxRead} more
        </p>
      )}
    </div>
  )
}
