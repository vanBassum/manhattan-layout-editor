import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type ReactNode,
} from "react"

import { Chart, type ChartPlaces } from "@/chart/Chart"
import { ChartToolbar } from "@/chart/ChartToolbar"
import { csvOf, download, panelsSvgOf, pngOf, svgOf } from "@/chart/export"
import { nearestIndex, valueAt, zoomed, type Range } from "@/chart/range"
import { sightOf, type Sight } from "@/chart/sight"
import type {
  ChartCurve,
  ChartData,
  ChartPoint,
  ChartStyle,
  ChartView,
} from "@/chart/types"
import { CursorTable } from "@/chart/CursorTable"
import {
  FloatingLayer,
  FloatingPanel,
  type Corner,
} from "@/components/FloatingPanel"
import { ToolbarButton } from "@/components/Toolbar"
import { HistoryTools, type Step } from "@/viewer/HistoryTools"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { useShortcuts } from "@/components/useShortcuts"

/**
 * Whether the curves are of what is set now. When they are old, or when that is not known yet, they can be looked at and
 * not be read.
 */
export type Standing = "current" | "unknown" | "old"

/** What sets the part of x that is in sight, when that is not the chart by itself: the knobs of an oscilloscope. */
export interface Frame {
  range: Range
  /** Somebody turned the wheel or moved the curves. */
  change: (update: (range: Range) => Range) => void
  /** Everything in sight. */
  fit: () => void
}

/** A window over the graph with what is read of it, and a button in the toolbar to show it. */
export interface Floating {
  title: string
  icon: ReactNode
  /** Where it is until somebody moves it. */
  corner?: Corner
  isResizable?: boolean
  isShownAtFirst?: boolean
  /** Small buttons in its bar. */
  actions?: ReactNode
  /** Null while there is nothing to read: then its button is there and the window is not. */
  content: ReactNode | null
}

const noneChosen: Record<string, boolean> = {}

interface Props {
  /** How it is drawn as long as nobody chose. It has to be stable. */
  style?: Partial<ChartStyle>
  /** Under this name the browser remembers how somebody looks at it: one for each project and analysis. */
  storageKey: string
  label: string
  /** Of a picture, and of the files that are made of it. */
  title: string
  /** The curves in the colours for dark or for light. Null as long as there is nothing to see. It has to be stable. */
  dataFor: ((isDark: boolean) => ChartData) | null
  standing: Standing
  /** In place of the curves as long as there are none. */
  placeholder: ReactNode
  /** Above the curves. */
  messages?: ReactNode
  /** Under the curves: what can be shown. */
  children?: ReactNode
  /** More for the menu View. */
  viewMenu?: ReactNode
  /** The group of curves that is pointed at in there. */
  pointedAt?: string | null
  picked?: { point: ChartPoint; about: ReactNode } | null
  onPick?: (point: ChartPoint, curve: ChartCurve) => void
  frame?: Frame
  /** More to see over the curves. */
  overlay?: (places: ChartPlaces) => ReactNode
  /** Told what part of x is in sight, once that stays the same for a moment. */
  onSight?: (range: Range) => void
  /** What it is getting more of, over the curves. */
  busy?: string | null
  /** What goes in a file with values, when that is more than what is drawn. */
  everything?: () => Promise<ChartData | null>
  /** Buttons before the others in the toolbar. */
  lead?: ReactNode
  /** Told why a file was not made, and null once one was. */
  onProblem?: (text: string | null) => void
  /** Windows over the graph, each with its button in the toolbar. */
  panels?: Floating[]
  /** Undo and redo of the design, in the toolbar and by their keys. */
  history?: { undo: Step; redo: Step }
}

/** The same for every chart, so that a logarithmic current stays that when there are other curves. */
const plain: ChartStyle = {
  isLogX: false,
  logScales: [],
  hasGrid: true,
  hasPoints: false,
}

/** A view is of one range of x. With another one it means nothing. */
interface StoredView extends ChartView {
  of: string
}

const nothing: ChartView = {}

/** Who turns a wheel is not done yet, in ms. */
const settleTime = 250

/**
 * A chart with everything that can be done with it: the same for every analysis, so that nobody has to learn it twice.
 * An analysis only says which curves there are.
 */
export function ChartPanel({
  style: initialStyle,
  storageKey,
  label,
  title,
  dataFor,
  standing,
  placeholder,
  messages,
  children,
  viewMenu,
  pointedAt,
  picked,
  onPick,
  frame,
  overlay,
  onSight,
  busy,
  everything,
  lead,
  onProblem,
  panels = [],
  history,
}: Props) {
  const isDark = useIsDark()
  const canRead = standing === "current"
  const startStyle = useMemo(
    () => ({ ...plain, ...initialStyle }),
    [initialStyle]
  )
  const [style, changeStyle] = useStored(`${storageKey}.style`, startStyle)
  const [stored, changeStored] = useStored<StoredView | null>(
    `${storageKey}.view`,
    null
  )
  const data = useMemo(() => dataFor?.(isDark) ?? null, [dataFor, isDark])
  const [chosenPanels, changeChosenPanels] = useStored(
    `${storageKey}.panels`,
    noneChosen
  )
  const isShown = ({ title, isShownAtFirst = false }: Floating) =>
    chosenPanels[title] ?? isShownAtFirst
  const toggle = (panel: Floating) =>
    changeChosenPanels((current) => ({
      ...current,
      [panel.title]: !isShown(panel),
    }))

  const subject = data ? subjectOf(data) : ""
  const [framedFrom, framedTo] = frame?.range ?? []
  const view = useMemo(
    (): ChartView => ({
      ...(stored?.of === subject ? stored : nothing),
      ...(framedFrom !== undefined &&
        framedTo !== undefined && { x: [framedFrom, framedTo] }),
    }),
    [stored, subject, framedFrom, framedTo]
  )
  const changeView = (update: (view: ChartView) => ChartView) => {
    frame?.change((range) => update({ x: range }).x ?? range)
    changeStored((current) => ({
      ...update(current?.of === subject ? current : nothing),
      of: subject,
    }))
  }
  const sight = useMemo(
    () => data && sightOf(data, view, style),
    [data, view, style]
  )

  const tellSight = useEffectEvent((from: number, to: number) =>
    onSight?.([from, to])
  )
  const [from, to] = sight?.x.range ?? []
  useEffect(() => {
    if (data === null || from === undefined || to === undefined) {
      return
    }
    const timer = setTimeout(() => tellSight(from, to), settleTime)
    return () => clearTimeout(timer)
  }, [data, from, to])

  const fit = () =>
    frame ? frame.fit() : changeView(({ cursors }) => ({ cursors }))
  useShortcuts({
    undo: history?.undo.take,
    redo: history?.redo.take,
    escape: () => {},
    fit,
  })

  /** A file that could not be made is told, and that it can be made again. */
  const tried = (make: () => Promise<void> | void) => async () => {
    onProblem?.(null)
    try {
      await make()
    } catch (problem) {
      onProblem?.(`No file was made. ${(problem as Error).message}`)
    }
  }

  const room = useRef<HTMLDivElement>(null)
  // The same for every graph: who wants them in one picture wants them in the next.
  const [hasPanels, changeHasPanels] = useStored("chart.export.panels", false)
  const svg = () => {
    // On paper, whatever the screen looks like.
    const onLight = dataFor!(false)
    const picture = svgOf(onLight, sightOf(onLight, view, style), {
      title,
      hasGrid: style.hasGrid,
    })
    const layer = room.current?.querySelector<HTMLElement>(
      "[data-floating-layer]"
    )
    return hasPanels && layer
      ? picture.replace(/<\/svg>$/, `${panelsSvgOf(layer)}</svg>`)
      : picture
  }
  const hasGaps =
    data &&
    data.curves.some(
      ({ scale, values }) =>
        sight?.y[scale]?.isLog &&
        values.some((value) => value !== null && value <= 0)
    )

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:order-2">
      <ChartToolbar
        style={style}
        onStyleChange={changeStyle}
        data={data}
        hasCursors={view.cursors !== undefined}
        onCursors={() =>
          changeView(({ cursors, ...current }) =>
            cursors || !data || !sight
              ? current
              : {
                  ...current,
                  cursors: [cursorAt(data, sight, 1), cursorAt(data, sight, 2)],
                }
          )
        }
        onFit={fit}
        onZoom={(factor) =>
          sight &&
          changeView((current) => ({
            ...current,
            x: zoomed(sight.x.range, 0.5, factor, sight.x.isLog),
          }))
        }
        exports={
          data && canRead
            ? {
                png: () =>
                  tried(async () =>
                    download(`${title}.png`, await pngOf(svg()))
                  )(),
                svg: () =>
                  tried(() =>
                    download(
                      `${title}.svg`,
                      new Blob([svg()], { type: "image/svg+xml" })
                    )
                  )(),
                csv: (decimal) =>
                  tried(async () => {
                    const all = everything ? await everything() : data
                    if (all) {
                      download(
                        `${title}.csv`,
                        new Blob([csvOf(all, decimal)], { type: "text/csv" })
                      )
                    }
                  })(),
                hasPanels,
                onHasPanels: (next) => changeHasPanels(() => next),
              }
            : null
        }
        viewMenu={viewMenu}
        lead={lead}
        history={history && <HistoryTools {...history} />}
        tools={panels.map((panel) => (
          <ToolbarButton
            key={panel.title}
            name={panel.title}
            isPressed={isShown(panel)}
            onClick={() => toggle(panel)}
          >
            {panel.icon}
          </ToolbarButton>
        ))}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto rounded-lg border bg-card">
        {messages}
        <div ref={room} className="relative min-h-64 flex-1">
          {data && sight ? (
            <Chart
              label={label}
              data={data}
              sight={sight}
              onViewChange={changeView}
              style={style}
              onStyleChange={changeStyle}
              cursors={view.cursors}
              pointedAt={pointedAt}
              picked={picked}
              onPick={onPick}
              isOld={!canRead}
              overlay={overlay}
            />
          ) : (
            <p className="absolute inset-0 grid place-items-center text-ui text-muted-foreground">
              {placeholder}
            </p>
          )}
          {data && sight && (
            <FloatingLayer storageKey={storageKey}>
              {view.cursors && canRead && (
                <FloatingPanel
                  title="Cursors"
                  onClose={() =>
                    changeView((current) => ({
                      ...current,
                      cursors: undefined,
                    }))
                  }
                >
                  <CursorTable
                    x={data.x}
                    curves={data.curves}
                    at={view.cursors}
                    isLog={sight.x.isLog}
                  />
                </FloatingPanel>
              )}
              {panels.map(
                (panel) =>
                  isShown(panel) &&
                  panel.content !== null && (
                    <FloatingWindow
                      key={panel.title}
                      panel={panel}
                      onClose={() => toggle(panel)}
                    />
                  )
              )}
            </FloatingLayer>
          )}
          {busy && (
            <p
              role="status"
              className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-popover px-2.5 py-1 text-xs text-muted-foreground shadow-sm ring-1 ring-foreground/10"
            >
              {busy}
            </p>
          )}
        </div>
        {hasGaps && (
          <p className="shrink-0 px-3 pb-1.5 text-xs text-muted-foreground">
            Values of 0 and below have no place on a logarithmic axis: they are
            gaps.
          </p>
        )}
        {children}
      </div>
    </main>
  )
}

const subjectOf = ({ x }: ChartData) =>
  [x.label, x.unit, x.values[0], x.values.at(-1)].join(" ")

/** The value that is the nearest to a third or two thirds of what is in sight. */
const cursorAt = (
  { x }: ChartData,
  { x: { range, isLog } }: Sight,
  thirds: 1 | 2
) => x.values[nearestIndex(x.values, valueAt(thirds / 3, range, isLog), isLog)]

/** The window of one of the panels of a graph. */
export function FloatingWindow({
  panel,
  onClose,
}: {
  panel: Floating
  onClose: () => void
}) {
  return (
    <FloatingPanel
      title={panel.title}
      corner={panel.corner}
      isResizable={panel.isResizable}
      actions={panel.actions}
      onClose={onClose}
    >
      {panel.content}
    </FloatingPanel>
  )
}
