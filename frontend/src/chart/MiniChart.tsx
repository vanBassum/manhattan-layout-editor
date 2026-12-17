import { positionOf, rangeOf, type Range } from "@/chart/range"
import { xText } from "@/chart/ticks"
import { quantity } from "@/components/quantity"

export interface MiniCurves {
  /** What is measured, such as "Ic(Q2)". */
  name: string
  unit: string
  /** Along the bottom. */
  x: { name: string; unit: string; values: number[] }
  /** Null where there is nothing. */
  curves: (number | null)[][]
  /**
   * In degrees, of the only curve. That makes it a small Bode plot: the frequency and the amplitude with every factor of
   * ten as long as the next, and the phase as a thin line with a scale of its own.
   */
  phase?: (number | null)[]
  /** The point that is looked at. Null when that is none of them. */
  point: { curve: number; index: number } | null
}

const width = 184
const height = 52
const edge = 4

/** A phase that turns less than this is as good as flat. */
const leastTurn = 10

const isThere = (value: number | null) => value !== null

/** The shape of some curves, to see at a glance. It has no axes: the highest and lowest value say how large it is. */
export function MiniChart({ name, unit, x, curves, phase, point }: MiniCurves) {
  const isBode = phase !== undefined
  const across: Range = [x.values[0], x.values[x.values.length - 1]]
  const values = curves.flat().filter(isThere)
  const up = rangeOf(values, isBode)
  const turns = phase?.filter(isThere) ?? []
  const around = rangeOf(turns, false, leastTurn)
  const at = (index: number, position: number) =>
    [
      edge + positionOf(x.values[index], across, isBode) * (width - 2 * edge),
      height - edge - position * (height - 2 * edge),
    ] as const
  const pathOf = (
    curve: (number | null)[],
    positionAt: (value: number) => number
  ) =>
    curve
      .map((value, k) =>
        value === null
          ? ""
          : `${curve[k - 1] == null ? "M" : "L"}${at(k, positionAt(value))
              .map((length) => length.toFixed(1))
              .join(" ")}`
      )
      .join("")
  const heightOf = (value: number) => positionOf(value, up, isBode)
  const value = point && curves[point.curve]?.[point.index]
  const dot = value != null ? at(point!.index, heightOf(value)) : null

  return (
    <figure className="space-y-0.5 pt-1">
      <figcaption className="text-[11px] text-muted-foreground">
        <Extent name={name} values={values} unit={unit} />
        {turns.length > 0 && (
          <Extent name="Phase, thin line" values={turns} unit="°" />
        )}
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${name} against ${x.name}`}
        className="block w-full rounded bg-muted/60"
      >
        {phase && (
          <path
            data-phase
            d={pathOf(phase, (value) => positionOf(value, around, false))}
            fill="none"
            className="stroke-muted-foreground"
            strokeWidth={0.75}
          />
        )}
        {curves.map((curve, k) => (
          <path
            key={k}
            d={pathOf(curve, heightOf)}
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
        <span>{xText(x, across[0])}</span>
        <span>{x.name}</span>
        <span>{xText(x, across[1])}</span>
      </p>
    </figure>
  )
}

/** The lowest and the highest value of a line. */
function Extent({
  name,
  values,
  unit,
}: {
  name: string
  values: number[]
  unit: string
}) {
  return (
    <span className="flex justify-between">
      <span>{name}</span>
      {values.length > 0 && (
        <span className="tabular-nums">
          {quantity(Math.min(...values), unit)} –{" "}
          {quantity(Math.max(...values), unit)}
        </span>
      )}
    </span>
  )
}
