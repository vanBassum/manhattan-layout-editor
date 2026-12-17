import { cn } from "cn"
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react"

import { colorOf } from "@/chart/palette"
import { HelpHint } from "@/components/HelpHint"
import { quantity } from "@/components/quantity"
import { useIsDark } from "@/settings/useIsDark"
import { analysisWindowHelp } from "@/viewer/simulation/help"
import type {
  SpectrumData,
  SpectrumStretch,
} from "@/viewer/simulation/transient/spectrum/spectrum"
import {
  endsOf,
  moved,
  roomOf,
  settingsOf,
  windowOf,
  type Grip,
  type Window,
} from "@/viewer/simulation/transient/spectrum/window"
import { pathOf, stripSize } from "@/viewer/simulation/transient/stripPath"

interface Props {
  stretch: SpectrumStretch
  stop: number
  /** A curve to recognise the time by. */
  curve: { seconds: number[]; values: (number | null)[]; hue: number } | null
  /** Null when nothing can be changed. */
  onChange: ((update: Partial<SpectrumData>) => void) | null
}

const grips: Record<Grip, string> = {
  from: "Start of the analysis window",
  to: "End of the analysis window",
  both: "Analysis window",
}

const keys: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  PageDown: -10,
  PageUp: 10,
}

/** Which part of the measurement the spectrum is of, to drag. It jumps from one whole period to the next. */
export function WindowStrip({ stretch, stop, curve, onChange }: Props) {
  const isDark = useIsDark()
  const strip = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{
    grip: Grip
    at: number
    from: Window
    now: Window
  } | null>(null)
  const room = roomOf(stretch, stop)
  const set = room && windowOf(stretch, room)
  // Somebody can have typed an end between two of the places that it jumps to.
  const [from, to] =
    room && drag ? endsOf(drag.now, room) : [stretch.from, stretch.to]
  const periods = drag?.now.periods ?? stretch.periods
  const path = useMemo(
    () => curve && pathOf(curve.seconds, curve.values, [0, stop]),
    [curve, stop]
  )
  const isFixed = !room || !onChange

  const change = (next: Window) => {
    if (
      room &&
      set &&
      (next.periods !== set.periods || next.before !== set.before)
    ) {
      onChange?.(settingsOf(next, room))
    }
  }
  const handle = (grip: Grip) => ({
    role: "slider",
    "aria-label": grips[grip],
    "aria-valuemin": 0,
    "aria-valuemax": stop,
    "aria-valuenow": grip === "from" ? from : to,
    "aria-valuetext": quantity(grip === "from" ? from : to, "s", 4),
    "aria-disabled": isFixed || undefined,
    tabIndex: isFixed ? -1 : 0,
    onPointerDown: (event: PointerEvent) => {
      if (event.button === 0 && set && onChange) {
        event.currentTarget.setPointerCapture(event.pointerId)
        setDrag({ grip, at: event.clientX, from: set, now: set })
      }
    },
    onPointerMove: (event: PointerEvent) => {
      if (drag && room) {
        const width = strip.current?.getBoundingClientRect().width || 1
        const by = ((event.clientX - drag.at) / width) * (stop / room.period)
        setDrag({
          ...drag,
          now: moved(drag.from, drag.grip, Math.round(by), room),
        })
      }
    },
    onPointerUp: () => {
      if (drag) {
        change(drag.now)
        setDrag(null)
      }
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key in keys && set && room) {
        event.preventDefault()
        change(moved(set, grip, keys[event.key], room))
      }
    },
  })
  const percent = (seconds: number) => `${(100 * seconds) / stop}%`

  return (
    <section
      aria-label="Analysis window"
      className="flex shrink-0 items-center gap-4 border-t px-3 py-1.5 text-xs text-muted-foreground tabular-nums"
    >
      <span className="w-32 shrink-0 whitespace-nowrap">
        <span className="flex items-center gap-1 font-semibold text-foreground">
          Analysis window <HelpHint {...analysisWindowHelp} />
        </span>
        <span className="block">
          {quantity(from, "s", 4)} – {quantity(to, "s", 4)}
        </span>
        {periods ? `${periods} periods` : "No periods"}
      </span>
      <div
        ref={strip}
        className="relative h-12 min-w-0 flex-1 touch-none rounded bg-muted/60 select-none"
      >
        {path && curve && (
          <svg
            viewBox={`0 0 ${stripSize.width} ${stripSize.height}`}
            preserveAspectRatio="none"
            aria-hidden
            className="absolute inset-0 size-full"
          >
            <path
              d={path}
              fill="none"
              stroke={colorOf(curve.hue, isDark)}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        <div
          {...handle("both")}
          title={
            isFixed
              ? undefined
              : "Drag it to another part of the measurement, or use the arrow keys"
          }
          className={cn(
            "absolute inset-y-0 rounded-sm border-y border-primary bg-primary/15 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            !isFixed && "cursor-grab"
          )}
          style={{ left: percent(from), width: percent(to - from) }}
        />
        {(["from", "to"] as const).map((grip) => (
          <div
            key={grip}
            {...handle(grip)}
            title={isFixed ? undefined : "Drag it: it jumps by whole periods"}
            className={cn(
              "absolute inset-y-0 grid w-4 -translate-x-1/2 place-items-center outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              !isFixed && "cursor-ew-resize"
            )}
            style={{ left: percent(grip === "from" ? from : to) }}
          >
            <span className="h-full w-1 rounded-full bg-primary" />
          </div>
        ))}
      </div>
      <span className="shrink-0">{quantity(stop, "s", 4)}</span>
    </section>
  )
}
