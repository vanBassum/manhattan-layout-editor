import type { ReactNode } from "react"

import type { ChartCurve } from "@/chart/types"
import { preciseQuantity } from "@/components/quantity"

/** More does not read at a glance. */
const maxRows = 10

interface Props {
  title: ReactNode
  /** Those to list, at most one for each column in a row. */
  curves: ChartCurve[]
  /** The place of the value to read of a curve. */
  indexOf: (curve: ChartCurve) => number
  /** The row that the mouse is closest to: when there are too many, those around it are shown. */
  nearestRow: string | null
}

/** What every curve has at one value of x. */
export function ValueTable({ title, curves, indexOf, nearestRow }: Props) {
  const columns = [...new Map(curves.map((c) => [c.column, c])).values()]
  const allRows = [...new Set(curves.map((c) => c.row))]
  const rows = around(allRows, allRows.indexOf(nearestRow))
  const valueOf = (row: string | null, column: string) => {
    const curve = curves.find((c) => c.row === row && c.column === column)
    const value = curve?.values[indexOf(curve)]
    return value == null ? "–" : preciseQuantity(value, curve!.unit)
  }
  const isGrid = allRows.some((row) => row !== null)

  return (
    <>
      <p className="pb-1 font-semibold tabular-nums">{title}</p>
      <table className="tabular-nums">
        {isGrid && (
          <thead>
            <tr>
              <th />
              {columns.map((c) => (
                <th key={c.column} className="pb-0.5 pl-3 text-right">
                  <Key color={c.columnColor}>{c.column}</Key>
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {isGrid
            ? rows.map((row) => (
                <tr
                  key={row}
                  data-nearest={row === nearestRow || undefined}
                  className="data-nearest:bg-accent"
                >
                  <th className="rounded-l py-0.5 pl-1 text-left font-normal text-muted-foreground [[data-nearest]>&]:text-foreground">
                    {row}
                  </th>
                  {columns.map((c) => (
                    <td
                      key={c.column}
                      className="pl-3 text-right last:rounded-r last:pr-1"
                    >
                      {valueOf(row, c.column)}
                    </td>
                  ))}
                </tr>
              ))
            : columns.map((c) => (
                <tr key={c.column}>
                  <th className="text-left">
                    <Key color={c.columnColor}>{c.column}</Key>
                  </th>
                  <td className="pl-3 text-right">{valueOf(null, c.column)}</td>
                </tr>
              ))}
        </tbody>
      </table>
      {rows.length < allRows.length && (
        <p className="pt-0.5 text-muted-foreground">
          {allRows.length - rows.length} more
        </p>
      )}
    </>
  )
}

/** A name with a piece of its line. */
export function Key({
  color,
  children,
}: {
  color: string
  children: ReactNode
}) {
  return (
    <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
      <span
        className="h-0.5 w-3 rounded-full"
        style={{ backgroundColor: color }}
      />
      {children}
    </span>
  )
}

function around<T>(all: T[], index: number): T[] {
  const start = Math.max(0, Math.min(index - maxRows / 2, all.length - maxRows))
  return all.slice(start, start + maxRows)
}
