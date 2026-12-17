import { cn } from "cn"
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"

import { AxisMenu, xAxis } from "@/chart/AxisMenu"
import { Callouts } from "@/chart/Callouts"
import { HelpHint, type Help } from "@/components/HelpHint"
import {
  groupOf,
  type ChartCurve,
  type ChartData,
  type ChartLimit,
  type ChartPoint,
  type ChartScale,
  type ChartStyle,
  type ChartView,
  type ChartX,
} from "@/chart/types"
import { CursorTable } from "@/chart/CursorTable"
import { CurveCanvas } from "@/chart/CurveCanvas"
import { boxOf, type PlotBox } from "@/chart/layout"
import { limitsOf, placesOfLimits } from "@/chart/limitPlaces"
import { xOf } from "@/chart/ownX"
import { Raster } from "@/chart/Raster"
import { LimitAreas, LimitFlags, LimitTable } from "@/chart/Limits"
import {
  isUsable,
  nearestIndex,
  positionOf,
  shifted,
  valueAt,
  zoomed,
  type Range,
} from "@/chart/range"
import type { Sight } from "@/chart/sight"
import { xText } from "@/chart/ticks"
import { useWheel } from "@/chart/useWheel"
import { ValueTable } from "@/chart/ValueTable"
import { placeNear, type ScreenPoint } from "@/components/cardPlace"
import { preciseQuantity } from "@/components/quantity"
import { useElementSize } from "@/components/useElementSize"
import { useIsDark } from "@/settings/useIsDark"

interface Props {
  label: string
  data: ChartData
  sight: Sight
  onViewChange: (update: (view: ChartView) => ChartView) => void
  style: ChartStyle
  onStyleChange: (update: (style: ChartStyle) => ChartStyle) => void
  cursors: [number, number] | undefined
  /** The group of curves that is pointed at somewhere else. */
  pointedAt?: string | null
  /** The point that was clicked last, and what can be done with it. */
  picked?: { point: ChartPoint; about: ReactNode } | null
  /** Left out: points cannot be picked. */
  onPick?: (point: ChartPoint, curve: ChartCurve) => void
  /** It is there to look at, but it cannot be read any more. */
  isOld?: boolean
  /** More to see over the curves. */
  overlay?: (places: ChartPlaces) => ReactNode
}

/** Where things are, in pixels. */
export interface ChartPlaces {
  box: PlotBox
  plot: { width: number; height: number }
  leftOf: (x: number) => number
  /** On the scale with this id. */
  topOf: (scale: string, value: number) => number
}

const noLimits: ChartLimit[] = []

/** How close the mouse has to be to a curve to make it stand out, in pixels. */
const litWithin = 16

/** How close the mouse has to be to a point with a name to jump to it, in pixels. */
const namedWithin = 14

/** A hand is never quite still: closer than this, in pixels, is a click and not a drag. */
const dragFrom = 4

/** Curves to zoom and move around in, and to read. It does not know what they are about. */
export function Chart({
  label,
  data,
  sight,
  onViewChange,
  style,
  onStyleChange,
  cursors: placed,
  pointedAt = null,
  picked = null,
  onPick,
  isOld = false,
  overlay,
}: Props) {
  const { x, scales, curves, raster, marks, limits = noLimits } = data
  const element = useRef<HTMLDivElement>(null)
  const size = useElementSize(element)
  const isDark = useIsDark()
  const [pointer, setPointer] = useState<ScreenPoint | null>(null)
  const drag = useRef<{ last: ScreenPoint; isMoving: boolean } | null>(null)

  /** The axis that is being set, and where the mouse asked for that. */
  const [menu, setMenu] = useState<{ axis: string; at: ScreenPoint } | null>(
    null
  )

  const box = useMemo(() => boxOf(scales.length), [scales.length])
  const plot = size && {
    width: Math.max(1, size.width - box.left - box.right),
    height: Math.max(1, size.height - box.top - box.bottom),
  }

  const plotWidth = plot?.width ?? 0

  const changeX = (change: (range: Range) => Range) => {
    const next = change(sight.x.range)
    if (isUsable(next, sight.x.isLog)) {
      onViewChange((current) => ({ ...current, x: next }))
    }
  }
  const changeY = (
    which: ChartScale[],
    change: (range: Range, isLog: boolean) => Range
  ) => {
    const next = which
      .map(({ id }) => ({ id, ...sight.y[id] }))
      .map(({ id, range, isLog }) => ({
        id,
        isLog,
        range: change(range, isLog),
      }))
      .filter(({ range, isLog }) => isUsable(range, isLog))
    onViewChange((current) => ({
      ...current,
      y: {
        ...current.y,
        ...Object.fromEntries(next.map(({ id, range }) => [id, range])),
      },
    }))
  }

  useWheel(element, (at, turned) => {
    if (!plot || !size) {
      return
    }
    const factor = Math.exp(turned * 0.0015)
    const height = 1 - (at.y - box.top) / plot.height
    if (raster) {
      changeX((range) =>
        zoomed(range, (at.x - box.left) / plot.width, factor, false)
      )
    } else if (at.x < box.left && scales[0]) {
      changeY([scales[0]], (range, isLog) =>
        zoomed(range, height, factor, isLog)
      )
    } else if (at.x > size.width - box.right && scales[1]) {
      changeY([scales[1]], (range, isLog) =>
        zoomed(range, height, factor, isLog)
      )
    } else {
      changeX((range) =>
        zoomed(range, (at.x - box.left) / plot.width, factor, sight.x.isLog)
      )
    }
  })

  const pointOf = ({ clientX, clientY, currentTarget }: PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect()
    return { x: clientX - left, y: clientY - top }
  }

  function onPointerMove(event: PointerEvent) {
    const at = pointOf(event)
    if (!drag.current || !plot) {
      setPointer(at)
      return
    }
    const { last: from, isMoving } = drag.current
    if (!isMoving && Math.hypot(at.x - from.x, at.y - from.y) < dragFrom) {
      return
    }
    setPointer(null)
    drag.current = { last: at, isMoving: true }
    changeX((range) =>
      shifted(range, (from.x - at.x) / plot.width, sight.x.isLog)
    )
    if (!raster) {
      changeY(scales, (range, isLog) =>
        shifted(range, (at.y - from.y) / plot.height, isLog)
      )
    }
  }

  const leftOf = (value: number) =>
    box.left +
    positionOf(value, sight.x.range, sight.x.isLog) * (plot?.width ?? 0)
  const isInside = (left: number) =>
    plot !== null && left >= box.left - 1 && left <= box.left + plot.width + 1

  const isRead =
    !isOld && plot !== null && pointer !== null && isInside(pointer.x)
  const under = isRead
    ? valueAt((pointer.x - box.left) / plot.width, sight.x.range, sight.x.isLog)
    : null
  const index =
    under === null ? null : nearestIndex(x.values, under, sight.x.isLog)
  const shown = index !== null && isInside(leftOf(x.values[index]))
  /** The place of what is the nearest to the mouse, in values of x that are not those of the axis. */
  const indexOf = (curve: Pick<ChartCurve, "x" | "names">) => {
    const own = xOf(curve, x)
    const named = curve.names?.filter(
      (name) => Math.abs(leftOf(own[name.index]) - pointer!.x) <= namedWithin
    )
    return named?.length
      ? named.reduce((best, name) =>
          Math.abs(leftOf(own[name.index]) - pointer!.x) <
          Math.abs(leftOf(own[best.index]) - pointer!.x)
            ? name
            : best
        ).index
      : curve.x
        ? nearestIndex(curve.x, under!, sight.x.isLog)
        : index!
  }
  const dots =
    index !== null && shown && plot
      ? curves.flatMap((curve) => {
          const { range, isLog } = sight.y[curve.scale]
          const value = curve.values[indexOf(curve)]
          if (value == null || (isLog && value <= 0)) {
            return []
          }
          const height = positionOf(value, range, isLog)
          return height >= 0 && height <= 1
            ? [{ curve, top: box.top + (1 - height) * plot.height }]
            : []
        })
      : []
  const nearest =
    pointer &&
    dots.reduce<(typeof dots)[number] | null>(
      (best, dot) =>
        !best || Math.abs(dot.top - pointer.y) < Math.abs(best.top - pointer.y)
          ? dot
          : best,
      null
    )
  const isNear =
    nearest !== null && Math.abs(nearest.top - pointer!.y) < litWithin
  /** The value of x that is read: of the curve that stands out, or else of the axis. */
  const readX =
    index === null
      ? null
      : nearest
        ? xOf(nearest.curve, x)[indexOf(nearest.curve)]
        : x.values[index]
  const readName =
    nearest?.curve.names?.find(({ index }) => index === indexOf(nearest.curve))
      ?.text ?? null
  const lit = pointedAt ?? (isNear ? groupOf(nearest.curve) : null)
  const litRow = curves.some(({ row }) => row === lit) ? lit : null
  const placedLimits = useMemo(
    () =>
      placesOfLimits(
        limitsOf(limits, litRow),
        x,
        (value) => positionOf(value, sight.x.range, sight.x.isLog) * plotWidth,
        plotWidth
      ),
    [limits, litRow, x, sight.x, plotWidth]
  )
  const limitProps = plot && { box, plot, placed: placedLimits }
  const mark = !isOld && picked && placeOf(picked.point)
  /** Where a point is on the screen. Null when it is not in sight. */
  function placeOf({ curve: id, index }: ChartPoint) {
    const curve = curves.find((c) => c.id === id)
    const value = curve?.values[index]
    if (!curve || value == null || !plot) {
      return null
    }
    const { range, isLog } = sight.y[curve.scale]
    const left = leftOf(xOf(curve, x)[index])
    const height = isLog && value <= 0 ? -1 : positionOf(value, range, isLog)
    return isInside(left) && height >= 0 && height <= 1
      ? { curve, left, top: box.top + (1 - height) * plot.height }
      : null
  }
  const cursors = isOld ? undefined : placed
  const moveCursor = (which: 0 | 1, value: number) =>
    onViewChange((current) => {
      const next: [number, number] = [...(current.cursors ?? [value, value])]
      next[which] = value
      return { ...current, cursors: next }
    })

  return (
    <>
      <div
        ref={element}
        role="group"
        aria-label={label}
        className={cn(
          "relative size-full touch-none overflow-hidden select-none",
          // Not at once, so that it does not flicker when it is only for a moment.
          isOld && "opacity-40 transition-opacity delay-150"
        )}
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { last: pointOf(event), isMoving: false }
          }
        }}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => {
          const isClick = drag.current !== null && !drag.current.isMoving
          drag.current = null
          setPointer(pointOf(event))
          if (isClick && isNear && nearest) {
            onPick?.(
              { curve: nearest.curve.id, index: indexOf(nearest.curve) },
              nearest.curve
            )
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => setPointer(null)}
      >
        {size && plot && limitProps && (
          <>
            <LimitAreas {...limitProps} />
            {data.floor && (
              <Floor
                name={data.floor.name}
                help={data.floor.help}
                box={box}
                plot={plot}
                up={positionOf(
                  data.floor.value,
                  sight.y[data.floor.scale].range,
                  sight.y[data.floor.scale].isLog
                )}
              />
            )}
            {raster && style.hasGrid && (
              <Raster {...raster} box={box} plot={plot} />
            )}
            <CurveCanvas
              x={x}
              scales={scales}
              curves={curves}
              sight={sight}
              width={size.width}
              height={size.height}
              box={box}
              raster={raster}
              hasGrid={style.hasGrid}
              hasPoints={style.hasPoints}
              isDark={isDark}
              lit={lit}
              taken={placedLimits.said}
            />
            {(raster ? [] : axisAreas(data, box, plot)).map(
              ({ id, name, ...place }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`Axis ${name}`}
                  title="Right-click to set this axis"
                  className="absolute rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  style={place}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    setMenu({
                      axis: id,
                      at: { x: event.clientX, y: event.clientY },
                    })
                  }}
                  onClick={(event) => {
                    // With the keyboard there is no right button.
                    if (event.detail === 0) {
                      const { left, top } =
                        event.currentTarget.getBoundingClientRect()
                      setMenu({ axis: id, at: { x: left, y: top } })
                    }
                  }}
                />
              )
            )}
            <LimitFlags {...limitProps} />
            {marks
              .filter(({ index }) => isInside(leftOf(x.values[index])))
              .map(({ index: at, text }) => (
                <div
                  key={at}
                  title={text}
                  data-mark
                  className="absolute h-2 w-0.5 -translate-x-1/2 bg-destructive"
                  style={{
                    left: leftOf(x.values[at]),
                    top: box.top + plot.height - 8,
                  }}
                />
              ))}
            {data.callouts && (
              <Callouts
                callouts={data.callouts}
                hasNames={data.hasCalloutNames}
                isSmall={data.areCalloutsSmall}
                curves={curves}
                sight={sight}
                box={box}
                plot={plot}
                lit={lit}
              />
            )}
            {overlay?.({
              box,
              plot,
              leftOf,
              topOf: (scale, value) =>
                box.top +
                (1 - positionOf(value, sight.y[scale].range, false)) *
                  plot.height,
            })}
            {readX !== null && shown && (
              <div
                className="pointer-events-none absolute w-px bg-muted-foreground/60"
                style={{
                  left: leftOf(readX),
                  top: box.top,
                  height: plot.height,
                }}
              />
            )}
            {nearest && (
              <div
                className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 bg-card"
                style={{
                  left: leftOf(readX!),
                  top: nearest.top,
                  borderColor: nearest.curve.color,
                }}
              />
            )}
            {mark && picked && (
              <>
                <div
                  data-picked
                  className="pointer-events-none absolute size-3.5 -translate-1/2 rounded-full border-2 border-card ring-2 ring-foreground"
                  style={{
                    left: mark.left,
                    top: mark.top,
                    backgroundColor: mark.curve.color,
                  }}
                />
                <div
                  className="absolute z-[6] flex items-center gap-2 rounded-lg bg-popover py-1 pr-1 pl-2.5 text-xs whitespace-nowrap shadow-md ring-1 ring-foreground/20"
                  style={
                    mark.left < size.width / 2
                      ? {
                          left: mark.left + 14,
                          top: Math.max(4, mark.top - 44),
                        }
                      : {
                          right: size.width - mark.left + 14,
                          top: Math.max(4, mark.top - 44),
                        }
                  }
                  onPointerDown={(event) => event.stopPropagation()}
                  onPointerUp={(event) => event.stopPropagation()}
                >
                  {picked.about}
                </div>
              </>
            )}
            {cursors?.map((value, which) => (
              <Cursor
                key={which}
                name={which === 0 ? "A" : "B"}
                value={value}
                x={x}
                isLog={sight.x.isLog}
                left={leftOf(value)}
                isShown={isInside(leftOf(value))}
                top={box.top}
                height={plot.height}
                valueUnder={(clientX) => {
                  const { left } = element.current!.getBoundingClientRect()
                  return valueAt(
                    (clientX - left - box.left) / plot.width,
                    sight.x.range,
                    sight.x.isLog
                  )
                }}
                onMove={(next) => moveCursor(which as 0 | 1, next)}
              />
            ))}
            {cursors && (
              <div
                className="pointer-events-none absolute max-h-[70%] overflow-hidden rounded-lg bg-popover/95 px-2.5 py-2 text-xs shadow-md ring-1 ring-foreground/10"
                style={{ right: box.right + 8, top: box.top + 8 }}
              >
                <CursorTable
                  x={x}
                  curves={curves}
                  at={cursors}
                  isLog={sight.x.isLog}
                />
              </div>
            )}
            {index !== null && shown && pointer && curves.length > 0 && (
              <Reading at={pointer} space={size}>
                <ValueTable
                  title={
                    <>
                      {readName ? `${readName} ·` : x.label} {xText(x, readX!)}
                      {x.zero !== undefined && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          ({preciseQuantity(readX!, x.unit)})
                        </span>
                      )}
                    </>
                  }
                  curves={curves}
                  indexOf={indexOf}
                  nearestRow={nearest?.curve.row ?? null}
                />
                {marks
                  .filter((mark) => mark.index === index)
                  .map(({ text }) => (
                    <p key={text} className="max-w-64 pt-1 text-destructive">
                      {text}
                    </p>
                  ))}
                <LimitTable
                  limits={limitsOf(limits, nearest?.curve.row ?? null)}
                  indexOf={({ x: own }) =>
                    own
                      ? own[0] <= readX! && readX! <= own[own.length - 1]
                        ? nearestIndex(own, readX!, sight.x.isLog)
                        : -1
                      : index!
                  }
                />
              </Reading>
            )}
          </>
        )}
      </div>
      {/* Beside it and not in it: what the mouse does in the menu is not meant for the curves. */}
      {menu && (
        <AxisMenu
          key={menu.axis}
          at={menu.at}
          axis={menu.axis}
          data={data}
          sight={sight}
          onViewChange={onViewChange}
          onStyleChange={onStyleChange}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  )
}

/** Where nothing is known of the curves, from the bottom up. */
function Floor({
  name,
  help,
  box,
  plot,
  up,
}: {
  name: string
  help: Help
  box: PlotBox
  plot: { width: number; height: number }
  /** Of the height, from 0 to 1. */
  up: number
}) {
  const height = Math.min(1, up) * plot.height
  return (
    height > 0 && (
      <div
        data-floor
        className="pointer-events-none absolute border-t border-dashed border-muted-foreground/50 bg-muted/70"
        style={{
          left: box.left,
          top: box.top + plot.height - height,
          width: plot.width,
          height,
        }}
      >
        {height > 18 && (
          <span className="pointer-events-auto absolute bottom-1 left-2 z-10 inline-flex items-center gap-0.5 rounded bg-card/85 pl-1 text-[11px] leading-4 text-muted-foreground">
            {name}
            <HelpHint {...help} />
          </span>
        )}
      </div>
    )
  )
}

/** What there is to read, beside the mouse and never under it. */
function Reading({
  at,
  space,
  children,
}: {
  at: ScreenPoint
  space: { width: number; height: number }
  children: ReactNode
}) {
  const card = useRef<HTMLDivElement>(null)
  const size = useElementSize(card)
  // The size is that of what is in it, without the edges.
  const full = size && { width: size.width + 20, height: size.height + 16 }
  return (
    <div
      ref={card}
      role="tooltip"
      className="pointer-events-none absolute z-10 rounded-lg bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
      style={
        full
          ? placeNear(at, full, space)
          : { left: 0, top: 0, visibility: "hidden" }
      }
    >
      {children}
    </div>
  )
}

/** A line to put somewhere. It always stands on a value that there is, and not between two of them. */
function Cursor({
  name,
  value,
  x,
  isLog,
  left,
  isShown,
  top,
  height,
  valueUnder,
  onMove,
}: {
  name: string
  value: number
  x: ChartX
  isLog: boolean
  left: number
  isShown: boolean
  top: number
  height: number
  valueUnder: (clientX: number) => number
  onMove: (value: number) => void
}) {
  const index = nearestIndex(x.values, value, isLog)
  const step = (by: number) =>
    onMove(x.values[Math.max(0, Math.min(index + by, x.values.length - 1))])

  function onKeyDown(event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[
      event.key
    ]
    if (by !== undefined) {
      event.preventDefault()
      step(by)
    }
  }

  if (!isShown) {
    return null
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`Cursor ${name}`}
      aria-valuenow={x.values[index]}
      aria-valuetext={xText(x, x.values[index])}
      aria-valuemin={x.values[0]}
      aria-valuemax={x.values.at(-1)}
      className="group absolute z-[5] w-3 -translate-x-1/2 cursor-ew-resize outline-none"
      style={{ left, top, height }}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 0) {
          event.stopPropagation()
          onMove(
            x.values[nearestIndex(x.values, valueUnder(event.clientX), isLog)]
          )
        }
      }}
    >
      <div className="mx-auto h-full w-px border-l border-dashed border-foreground/70 group-focus-visible:border-solid group-focus-visible:border-primary" />
      <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 rounded bg-foreground px-1 text-[10px] font-semibold text-background">
        {name}
      </span>
    </div>
  )
}

/** The places of the axes, around the curves. */
const axisAreas = (
  { x, scales }: ChartData,
  box: PlotBox,
  plot: { width: number; height: number }
) => [
  {
    id: xAxis,
    name: x.label,
    left: box.left,
    top: box.top + plot.height,
    width: plot.width,
    height: box.bottom,
  },
  ...scales.slice(0, 2).map(({ id, label }, k) => ({
    id,
    name: label,
    left: k === 0 ? 0 : box.left + plot.width,
    top: box.top,
    width: k === 0 ? box.left : box.right,
    height: plot.height,
  })),
]
