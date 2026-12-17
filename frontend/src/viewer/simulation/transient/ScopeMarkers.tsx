import { cn } from "cn"
import { useRef, type PointerEvent, type ReactNode } from "react"

import type { ChartPlaces } from "@/chart/Chart"
import { colorOf } from "@/chart/palette"
import type { ChartScale } from "@/chart/types"
import {
  scaleOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import type { Look } from "@/viewer/simulation/channels/looks"
import { raster, snapped } from "@/viewer/simulation/transient/scope"
import type { Scope } from "@/viewer/simulation/transient/useScope"

interface Props {
  places: ChartPlaces
  scales: ChartScale[]
  channels: ShownChannel[]
  scope: Scope
  isDark: boolean
  onLook: (key: string, update: Partial<Look>) => void
}

/** Markers closer than this are beside each other, in pixels. */
const size = { width: 22, height: 16 }

/** Where the 0 of every channel is, and the trigger. They can be moved, and so can everything that they say in a field. */
export function ScopeMarkers({
  places: { box, plot, leftOf, topOf },
  scales,
  channels,
  scope: { zero, trigger, setTrigger },
  isDark,
  onLook,
}: Props) {
  const middleOf = ({ range: [low, high] = [0, 0] }: ChartScale) =>
    (low + high) / 2
  const bottom = box.top + plot.height
  const into = (top: number) => Math.min(Math.max(top, box.top), bottom)
  const taken: { top: number; left: number }[] = []
  const grounds = channels.flatMap((channel, k) => {
    const scale = scales.find(({ id }) => id === scaleOf(channel))
    if (!scale || channel.look.isHidden) {
      return []
    }
    const top = into(topOf(scale.id, 0))
    const beside = taken.filter(
      (other) => Math.abs(other.top - top) < size.height
    ).length
    const left = box.left + beside * (size.width + 1)
    taken.push({ top, left })
    return [{ channel, scale, name: `${k + 1}`, top, left }]
  })
  const source = channels.at(trigger.index)
  const sourceScale =
    source &&
    !source.look.isHidden &&
    scales.find(({ id }) => id === scaleOf(source))
  const at = zero === undefined ? null : leftOf(zero)
  const isInSight =
    at !== null && at >= box.left - 1 && at <= box.left + plot.width + 1
  const levelTop =
    sourceScale && trigger.levelNow !== null && !trigger.isOff
      ? topOf(sourceScale.id, trigger.levelNow)
      : null
  const color = source && colorOf(source.look.hue, isDark)

  return (
    <>
      {isInSight && (
        <div
          data-trigger
          className="pointer-events-none absolute -translate-x-1/2"
          style={{ left: at, top: box.top, height: plot.height }}
        >
          <div
            className="mx-auto h-full w-0 border-l border-dashed"
            style={{ borderColor: color }}
          />
          <svg
            viewBox="0 0 12 9"
            className="absolute -top-2.5 left-1/2 w-3 -translate-x-1/2"
          >
            <path d="M0 0H12L6 9Z" fill={color} />
          </svg>
        </div>
      )}
      {grounds.map(({ channel: { key, title, look }, scale, name, ...at }) => (
        <Handle
          key={key}
          title={`0 of CH${name}, ${title}. Drag it to move the curve.`}
          className="pl-1 text-left"
          style={{
            left: at.left,
            top: at.top - size.height / 2,
            backgroundColor: colorOf(look.hue, isDark),
            clipPath: "polygon(0 0, 70% 0, 100% 50%, 70% 100%, 0 100%)",
          }}
          // Down with the curve is another value in the middle of the screen, that is higher.
          onMove={(down, from) =>
            onLook(key, {
              perDivision: scale.step as number,
              offset: snapped(
                from + (down / plot.height) * raster.down * Number(scale.step),
                Number(scale.step)
              ),
            })
          }
          start={middleOf(scale)}
        >
          {name}
        </Handle>
      ))}
      {sourceScale &&
        levelTop !== null &&
        levelTop >= box.top - 1 &&
        levelTop <= bottom + 1 && (
          <Handle
            title="Level of the trigger. Drag it to another one."
            className="pr-1 text-right"
            style={{
              left: box.left + plot.width - size.width,
              top: levelTop - size.height / 2,
              backgroundColor: color,
              clipPath: "polygon(30% 0, 100% 0, 100% 100%, 30% 100%, 0 50%)",
            }}
            onMove={(down, from) =>
              setTrigger({
                level: snapped(
                  from -
                    (down / plot.height) *
                      raster.down *
                      Number(sourceScale.step),
                  Number(sourceScale.step)
                ),
              })
            }
            start={trigger.levelNow!}
          >
            T
          </Handle>
        )}
    </>
  )
}

/** Something at the side of the screen to move up and down. With the keyboard there are the fields that say the same. */
function Handle({
  title,
  className,
  style,
  start,
  onMove,
  children,
}: {
  title: string
  className: string
  style: React.CSSProperties
  /** What it stands for now. */
  start: number
  /** How far down it is since it was taken, in pixels, and what it stood for then. */
  onMove: (down: number, from: number) => void
  children: ReactNode
}) {
  const taken = useRef<{ at: number; from: number } | null>(null)
  const stop = (event: PointerEvent) => {
    event.stopPropagation()
    taken.current = null
  }
  return (
    <div
      aria-hidden
      title={title}
      className={cn(
        "absolute z-[4] cursor-ns-resize touch-none text-[11px] leading-4 font-semibold text-background",
        className
      )}
      style={{ width: size.width, height: size.height, ...style }}
      onPointerDown={(event) => {
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        taken.current = { at: event.clientY, from: start }
      }}
      onPointerMove={(event) => {
        if (taken.current) {
          event.stopPropagation()
          onMove(event.clientY - taken.current.at, taken.current.from)
        }
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {children}
    </div>
  )
}
