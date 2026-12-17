import { cn } from "cn"
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"

import type {
  ChartCurve,
  ChartMark,
  ChartScale,
  ChartView,
  ChartX,
} from "@/chart/types"
import { CursorTable } from "@/chart/CursorTable"
import { CurveCanvas } from "@/chart/CurveCanvas"
import { boxOf } from "@/chart/layout"
import {
  isUsable,
  nearestIndex,
  positionOf,
  rangeOf,
  shifted,
  valueAt,
  zoomed,
  type Range,
} from "@/chart/range"
import { useWheel } from "@/chart/useWheel"
import { ValueTable } from "@/chart/ValueTable"
import { placeNear, type ScreenPoint } from "@/components/cardPlace"
import { useElementSize } from "@/components/useElementSize"
import { useIsDark } from "@/settings/useIsDark"

interface Props {
  label: string
  x: ChartX
  /** The first two have an axis, on the left and on the right. */
  scales: ChartScale[]
  /** Those that are in sight. */
  curves: ChartCurve[]
  marks?: ChartMark[]
  view: ChartView
  onViewChange: (update: (view: ChartView) => ChartView) => void
  hasGrid?: boolean
  /** A dot on every value. */
  hasPoints?: boolean
  /** It is there to look at, but it cannot be read any more. */
  isOld?: boolean
}

/** Curves to zoom and move around in, and to read. It does not know what they are about. */
export function Chart({
  label,
  x,
  scales,
  curves,
  marks = [],
  view,
  onViewChange,
  hasGrid = true,
  hasPoints = false,
  isOld = false,
}: Props) {
  const element = useRef<HTMLDivElement>(null)
  const size = useElementSize(element)
  const isDark = useIsDark()
  const [pointer, setPointer] = useState<ScreenPoint | null>(null)
  const drag = useRef<ScreenPoint | null>(null)

  const fitted = useMemo(() => fit(x, scales, curves), [x, scales, curves])
  const ranges = useMemo(() => {
    const usable = (range: Range | undefined, isLog: boolean) =>
      range && isUsable(range, isLog) ? range : undefined
    return {
      x: usable(view.x, x.isLog) ?? fitted.x,
      y: Object.fromEntries(
        scales.map(({ id, isLog }) => [
          id,
          usable(view.y?.[id], isLog) ?? fitted.y[id],
        ])
      ),
    }
  }, [view.x, view.y, x, scales, fitted])

  const box = useMemo(() => boxOf(scales.length), [scales.length])
  const plot = size && {
    width: Math.max(1, size.width - box.left - box.right),
    height: Math.max(1, size.height - box.top - box.bottom),
  }

  const changeX = (change: (range: Range) => Range) => {
    const next = change(ranges.x)
    if (isUsable(next, x.isLog)) {
      onViewChange((current) => ({ ...current, x: next }))
    }
  }
  const changeY = (
    which: ChartScale[],
    change: (range: Range, isLog: boolean) => Range
  ) => {
    const next = which
      .map(({ id, isLog }) => ({
        id,
        isLog,
        range: change(ranges.y[id], isLog),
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
    if (at.x < box.left && scales[0]) {
      changeY([scales[0]], (range, isLog) =>
        zoomed(range, height, factor, isLog)
      )
    } else if (at.x > size.width - box.right && scales[1]) {
      changeY([scales[1]], (range, isLog) =>
        zoomed(range, height, factor, isLog)
      )
    } else {
      changeX((range) =>
        zoomed(range, (at.x - box.left) / plot.width, factor, x.isLog)
      )
    }
  })

  const pointOf = ({ clientX, clientY, currentTarget }: PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect()
    return { x: clientX - left, y: clientY - top }
  }

  function onPointerMove(event: PointerEvent) {
    const at = pointOf(event)
    const from = drag.current
    if (!from || !plot) {
      setPointer(at)
      return
    }
    drag.current = at
    changeX((range) => shifted(range, (from.x - at.x) / plot.width, x.isLog))
    changeY(scales, (range, isLog) =>
      shifted(range, (at.y - from.y) / plot.height, isLog)
    )
  }

  const leftOf = (value: number) =>
    box.left + positionOf(value, ranges.x, x.isLog) * (plot?.width ?? 0)
  const isInside = (left: number) =>
    plot !== null && left >= box.left - 1 && left <= box.left + plot.width + 1

  const isRead =
    !isOld && plot !== null && pointer !== null && isInside(pointer.x)
  const index = isRead
    ? nearestIndex(
        x.values,
        valueAt((pointer.x - box.left) / plot.width, ranges.x, x.isLog),
        x.isLog
      )
    : null
  const shown = index !== null && isInside(leftOf(x.values[index]))
  const dots =
    index !== null && shown && plot
      ? curves.flatMap((curve) => {
          const scale = scales.find(({ id }) => id === curve.scale)
          const value = curve.values[index]
          if (!scale || value == null || (scale.isLog && value <= 0)) {
            return []
          }
          const height = positionOf(value, ranges.y[scale.id], scale.isLog)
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
  const cursors = isOld ? undefined : view.cursors
  const moveCursor = (which: 0 | 1, value: number) =>
    onViewChange((current) => {
      const next: [number, number] = [...(current.cursors ?? [value, value])]
      next[which] = value
      return { ...current, cursors: next }
    })

  return (
    <div
      ref={element}
      role="group"
      aria-label={label}
      className={cn(
        "relative size-full touch-none overflow-hidden select-none",
        isOld && "opacity-40"
      )}
      onPointerDown={(event) => {
        if (event.button === 0) {
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = pointOf(event)
          setPointer(null)
        }
      }}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => {
        drag.current = null
        setPointer(pointOf(event))
      }}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => setPointer(null)}
    >
      {size && plot && (
        <>
          <CurveCanvas
            x={x}
            scales={scales}
            curves={curves}
            ranges={ranges}
            width={size.width}
            height={size.height}
            box={box}
            hasGrid={hasGrid}
            hasPoints={hasPoints}
            isDark={isDark}
          />
          {marks
            .filter((mark) => isInside(leftOf(x.values[mark.index])))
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
          {index !== null && shown && (
            <div
              className="pointer-events-none absolute w-px bg-muted-foreground/60"
              style={{
                left: leftOf(x.values[index]),
                top: box.top,
                height: plot.height,
              }}
            />
          )}
          {dots.map(({ curve, top }) => (
            <div
              key={curve.id}
              className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 bg-card"
              style={{
                left: leftOf(x.values[index!]),
                top,
                borderColor: curve.color,
                opacity: curve.isFaded ? 0.15 : 1,
              }}
            />
          ))}
          {cursors?.map((value, which) => (
            <Cursor
              key={which}
              name={which === 0 ? "A" : "B"}
              value={value}
              x={x}
              left={leftOf(value)}
              isShown={isInside(leftOf(value))}
              top={box.top}
              height={plot.height}
              valueUnder={(clientX) => {
                const { left } = element.current!.getBoundingClientRect()
                return valueAt(
                  (clientX - left - box.left) / plot.width,
                  ranges.x,
                  x.isLog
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
                at={[
                  nearestIndex(x.values, cursors[0], x.isLog),
                  nearestIndex(x.values, cursors[1], x.isLog),
                ]}
              />
            </div>
          )}
          {index !== null && shown && pointer && curves.length > 0 && (
            <Reading at={pointer} space={size}>
              <ValueTable
                title={`${x.label} ${x.values[index]} ${x.unit}`}
                curves={curves}
                index={index}
                nearestRow={nearest?.curve.row ?? null}
              />
              {marks
                .filter((mark) => mark.index === index)
                .map(({ text }) => (
                  <p key={text} className="max-w-64 pt-1 text-destructive">
                    {text}
                  </p>
                ))}
            </Reading>
          )}
        </>
      )}
    </div>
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
  left: number
  isShown: boolean
  top: number
  height: number
  valueUnder: (clientX: number) => number
  onMove: (value: number) => void
}) {
  const index = nearestIndex(x.values, value, x.isLog)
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
      aria-valuetext={`${x.values[index]} ${x.unit}`}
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
            x.values[nearestIndex(x.values, valueUnder(event.clientX), x.isLog)]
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

function fit(x: ChartX, scales: ChartScale[], curves: ChartCurve[]) {
  const all: Range = [x.values[0], x.values[x.values.length - 1]]
  const y = Object.fromEntries(
    scales.map(({ id, isLog, range }) => [
      id,
      range && !isLog
        ? range
        : rangeOf(
            curves
              .filter(({ scale }) => scale === id)
              .flatMap(({ values }) => values.filter((v) => v !== null)),
            isLog
          ),
    ])
  )
  return { x: isUsable(all, x.isLog) ? all : rangeOf(x.values, x.isLog), y }
}
