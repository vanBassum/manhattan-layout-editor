import { positionOf, rangeOf, type Range } from "@/chart/range"
import { quantity } from "@/components/quantity"

export interface MiniCurves {
  /** What is measured, such as "Ic(Q2)". */
  name: string
  unit: string
  /** Along the bottom. */
  x: { name: string; unit: string; values: number[] }
  /** Null where there is nothing. */
  curves: (number | null)[][]
  /** The point that is looked at. Null when that is none of them. */
  point: { curve: number; index: number } | null
}

const width = 184
const height = 52
const edge = 4

/** The shape of some curves, to see at a glance. It has no axes: the highest and lowest value say how large it is. */
export function MiniChart({ name, unit, x, curves, point }: MiniCurves) {
  const across: Range = [x.values[0], x.values[x.values.length - 1]]
  const values = curves.flat().filter((value) => value !== null)
  const up = rangeOf(values, false)
  const at = (index: number, value: number) =>
    [
      edge + positionOf(x.values[index], across, false) * (width - 2 * edge),
      height - edge - positionOf(value, up, false) * (height - 2 * edge),
    ] as const
  const pathOf = (curve: (number | null)[]) =>
    curve
      .map((value, k) =>
        value === null
          ? ""
          : `${curve[k - 1] == null ? "M" : "L"}${at(k, value)
              .map((length) => length.toFixed(1))
              .join(" ")}`
      )
      .join("")
  const value = point && curves[point.curve]?.[point.index]
  const dot = value != null ? at(point!.index, value) : null

  return (
    <figure className="space-y-0.5 pt-1">
      <figcaption className="flex justify-between text-[11px] text-muted-foreground">
        <span>{name}</span>
        {values.length > 0 && (
          <span className="tabular-nums">
            {quantity(Math.min(...values), unit)} –{" "}
            {quantity(Math.max(...values), unit)}
          </span>
        )}
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${name} against ${x.name}`}
        className="block w-full rounded bg-muted/60"
      >
        {curves.map((curve, k) => (
          <path
            key={k}
            d={pathOf(curve)}
            fill="none"
            className="stroke-primary"
            strokeWidth={k === point?.curve ? 2 : 1.25}
            opacity={point === null ? 0.75 : k === point.curve ? 1 : 0.25}
          />
        ))}
        {dot && (
          <>
            <path
              d={`M${dot[0]} 0V${height}`}
              className="stroke-muted-foreground/50"
              strokeDasharray="2 2"
            />
            <circle
              cx={dot[0]}
              cy={dot[1]}
              r={3}
              strokeWidth={1.5}
              className="fill-card stroke-primary"
            />
          </>
        )}
      </svg>
      <p className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>
          {across[0]} {x.unit}
        </span>
        <span>{x.name}</span>
        <span>
          {across[1]} {x.unit}
        </span>
      </p>
    </figure>
  )
}
