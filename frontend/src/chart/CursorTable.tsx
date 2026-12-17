import { xText } from "@/chart/ticks"
import type { ChartCurve, ChartX } from "@/chart/types"
import { Key } from "@/chart/ValueTable"
import { quantity } from "@/components/quantity"

interface Props {
  x: ChartX
  curves: ChartCurve[]
  /** Where the two cursors are in the values of x. */
  at: [number, number]
}

/** What every curve has at both cursors, and what is between them. */
export function CursorTable({ x, curves, at: [a, b] }: Props) {
  const cells = (values: (number | null)[], unit: string) => {
    const [from, to] = [values[a], values[b]]
    const difference = from == null || to == null ? null : to - from
    return [from, to, difference].map((value, k) => (
      <td key={k} className="pl-3 text-right whitespace-nowrap">
        {value == null ? "–" : quantity(value, unit)}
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
                {xText(x, Number(value.toPrecision(6)))}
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
            {cells(curve.values, curve.unit)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
