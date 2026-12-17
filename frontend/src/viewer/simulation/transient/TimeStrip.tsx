import type { KeyboardEvent, PointerEvent } from "react"

import { colorOf } from "@/chart/palette"
import { positionOf, rangeOf, type Range } from "@/chart/range"
import { preciseQuantity, quantity } from "@/components/quantity"
import { useIsDark } from "@/settings/useIsDark"
import { useLooks } from "@/viewer/simulation/channels/looks"
import { frameAt, type Film } from "@/viewer/simulation/transient/film"

interface Props {
  film: Film
  index: number
  /** What the channels look at. */
  readings: string[]
  /** Under which the browser remembers how the channels look. */
  looksKey: string
  onShow: (index: number) => void
}

const height = 40
/** A picture of the channels needs no more; it is as wide as there is room. */
const width = 1000

/** How many frames Page Up and Page Down skip. */
const leap = 10

/** The channels over the time that the moments are of, to drag through. With the arrows it goes step by step. */
export function TimeStrip({ film, index, readings, looksKey, onShow }: Props) {
  const isDark = useIsDark()
  const { looks } = useLooks(looksKey, readings)
  const { seconds } = film
  const last = seconds.length - 1
  const range: Range = [seconds[0], seconds[last]]
  const at = positionOf(seconds[index], range, false)
  const go = (next: number) => onShow(Math.min(last, Math.max(0, next)))

  function follow({ clientX, currentTarget }: PointerEvent) {
    const { left, width } = currentTarget.getBoundingClientRect()
    const part = Math.min(1, Math.max(0, (clientX - left) / (width || 1)))
    onShow(frameAt(film, range[0] + part * (range[1] - range[0])))
  }
  function onKeyDown(event: KeyboardEvent) {
    const next = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      PageDown: index - leap,
      PageUp: index + leap,
      Home: 0,
      End: last,
    }[event.key]
    if (next !== undefined) {
      event.preventDefault()
      go(next)
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1 text-xs text-muted-foreground tabular-nums">
      <span>{quantity(range[0], "s")}</span>
      <div
        role="slider"
        aria-label="Moment"
        aria-valuemin={range[0]}
        aria-valuemax={range[1]}
        aria-valuenow={seconds[index]}
        aria-valuetext={preciseQuantity(seconds[index], "s")}
        tabIndex={0}
        title="Drag to another moment, or use the arrow keys"
        className="relative h-10 min-w-0 flex-1 cursor-ew-resize touch-none rounded bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId)
            follow(event)
          }
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            follow(event)
          }
        }}
        onKeyDown={onKeyDown}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 size-full"
        >
          {readings.map((name, k) => {
            const values = film.readings.find(
              (reading) => reading.name === name
            )?.values
            return (
              values &&
              !looks[k].isHidden && (
                <path
                  key={name}
                  d={pathOf(seconds, values, range)}
                  fill="none"
                  stroke={colorOf(looks[k].hue, isDark)}
                  strokeWidth={1.25}
                  vectorEffect="non-scaling-stroke"
                />
              )
            )
          })}
        </svg>
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground"
          style={{ left: `${100 * at}%` }}
        />
      </div>
      <span>{quantity(range[1], "s")}</span>
    </div>
  )
}

/** Keeps the room of the strip until it is there, so that the drawing above it does not jump. */
export const TimeStripToCome = () => (
  <div className="rounded-lg border bg-card px-3 py-1">
    <div className="h-10 animate-pulse rounded bg-muted/60" />
  </div>
)

function pathOf(seconds: number[], values: (number | null)[], across: Range) {
  const up = rangeOf(
    values.filter((value) => value !== null),
    false
  )
  return values
    .map((value, k) =>
      value === null
        ? ""
        : `${values[k - 1] == null ? "M" : "L"}${(
            positionOf(seconds[k], across, false) * width
          ).toFixed(
            1
          )} ${((1 - positionOf(value, up, false)) * height).toFixed(1)}`
    )
    .join("")
}
