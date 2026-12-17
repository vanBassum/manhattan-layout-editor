import { xOf } from "@/chart/ownX"
import { nearestIndex } from "@/chart/range"
import { xText } from "@/chart/ticks"
import type { ChartCurve, ChartX } from "@/chart/types"
import { Key } from "@/chart/ValueTable"
import { preciseQuantity } from "@/components/quantity"

interface Props {
  x: ChartX
  curves: ChartCurve[]
  /** Where the two cursors are. */
  at: [number, number]
  isLog: boolean
}

/** What every curve has at both cursors, and what is between them. */
export function CursorTable({ x, curves, at, isLog }: Props) {
  const [a, b] = at.map((value) => nearestIndex(x.values, value, isLog))
  const cells = (curve: ChartCurve) => {
    // Every curve by what is the nearest of itself.
    const [from, to] = curve.x
      ? at.map(
          (value) => curve.values[nearestIndex(xOf(curve, x), value, isLog)]
        )
      : [curve.values[a], curve.values[b]]
    const difference = from == null || to == null ? null : to - from
    return [from, to, difference].map((value, k) => (
      <td key={k} className="pl-3 text-right whitespace-nowrap">
        {value == null ? "–" : preciseQuantity(value, curve.unit)}
      </td>
    ))
  }
  return (
    <table aria-label="Cursors" className="tabular-nums">
      <thead>
        <tr className="text-muted-foreground">
          <th />
          {["A", "B", "B − A"].map((name) => (
            <th key={name} className="pl-3 text-right font-medium">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th className="text-left font-medium">{x.label}</th>
          {[x.values[a], x.values[b], x.values[b] - x.values[a]].map(
            (value, k) => (
              <td key={k} className="pl-3 text-right whitespace-nowrap">
                {xText(x, value)}
              </td>
            )
          )}
        </tr>
        {curves.map((curve) => (
          <tr key={curve.id}>
            <th className="text-left font-normal">
              <Key color={curve.color}>
                {curve.column}
                {curve.row !== null && (
                  <span className="font-normal text-muted-foreground">
                    {curve.row}
                  </span>
                )}
              </Key>
            </th>
            {cells(curve)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
