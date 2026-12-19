import { cn } from "cn"
import { useMemo, useRef, type ReactNode } from "react"

import { useStored } from "@/settings/useStored"
import { DesignCanvas } from "@/viewer/canvas/DesignCanvas"
import { freePlace, placeBeside, placeNear } from "@/components/cardPlace"
import {
  isAbout,
  onWires,
  pointOnWire,
  type CardSubject,
  type ChangeCards,
  type OpenCard,
} from "@/viewer/canvas/cards"
import { cardWidth } from "@/viewer/canvas/ProbeCard"
import { ProbeCards } from "@/viewer/canvas/ProbeCards"
import { HoverCard } from "@/viewer/canvas/HoverCard"
import { useHover } from "@/viewer/canvas/useHover"
import { useView } from "@/viewer/canvas/useView"
import { onScreen, type Place } from "@/viewer/canvas/viewport"
import type { Design, DrawingName, WireStretch } from "@/viewer/design"
import { useLayers } from "@/viewer/layers"
import type { Selected, Selection } from "@/viewer/selection"
import type { Step } from "@/viewer/HistoryTools"
import { Toolbar } from "@/viewer/Toolbar"
import { useGridLines } from "@/viewer/useGridLines"
import { useShortcuts } from "@/components/useShortcuts"

interface Props {
  projectId: string
  name: DrawingName
  design: Design | undefined
  selected: Selected | null
  onSelect: (selection: Selection | null) => void
  undo: Step
  redo: Step
  /** Cards about what is pointed at. Left out: pointing does nothing, and a click selects. */
  probes?: Probes
  /** Buttons before the others in the toolbar. */
  lead?: ReactNode
  /**
   * False: only the drawing, edge to edge, as in a panel on the bench. Zooming and moving go on with the mouse and
   * the keys.
   */
  hasToolbar?: boolean
  /** Messages about the drawing. */
  children: ReactNode
  /** Below the drawing, which then has less room. */
  foot?: ReactNode
}

export interface Probes {
  /** The stretches of wire that there are. */
  wires: WireStretch[]
  /** About as high as a card gets: it is not there yet to measure. */
  height: number
  /** What to say about something. In a card that stays open it can have something to set. */
  about: (subject: CardSubject, isOpen: boolean) => ReactNode
  /** Whether there is something wrong with it. */
  isWarned: (subject: CardSubject) => boolean
  /** Those that stay open: a click opens one, and another click closes it. */
  open: OpenCard[]
  onChange: ChangeCards
}

const noCards: OpenCard[] = []
const noItems: Design["drawing"]["items"] = []

/** The drawing with its toolbar. Each drawing of each project keeps its own place. */
export function DrawingArea({
  projectId,
  name,
  design,
  selected,
  onSelect,
  undo,
  redo,
  probes,
  lead,
  hasToolbar = true,
  children,
  foot,
}: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [place, changePlace] = useStored<Place | null>(
    `place.${projectId}.${name}`,
    null
  )
  const view = useView(svg, design?.drawing.bounds, place, changePlace)
  const [layers] = useLayers(name)
  const [linesPerMajor] = useGridLines(name)
  const hover = useHover()
  const wires = probes?.wires
  const hovered = probes
    ? design?.parts.find(({ reference }) => reference === hover.target?.part)
    : undefined
  const hoveredWire =
    hover.target?.wire != null ? wires?.[hover.target.wire] : undefined
  const litPart = hovered?.reference
  const litWire = hoveredWire && hover.target?.wire
  const litWires = useMemo(
    () =>
      (wires ?? []).flatMap(({ parts }, index) =>
        index === litWire || (litPart && parts.includes(litPart)) ? [index] : []
      ),
    [wires, litPart, litWire]
  )
  useShortcuts({
    undo: undo.take,
    redo: redo.take,
    escape: () => !probes && onSelect(null),
    fit: view?.fit,
  })

  const items = design?.drawing.items ?? noItems
  const open = onWires(probes?.open ?? noCards, items)
  const changeOpen: ChangeCards = (update) =>
    probes?.onChange((cards) => update(onWires(cards, items)))
  const isOpen = (subject: CardSubject) =>
    open.some((card) => isAbout(card, subject))

  /** Opens a card on what was clicked, or closes the one that there is. */
  function pick(target: Element) {
    const { part: reference, wire: index } =
      target.closest<SVGElement>("[data-part], [data-wire]")?.dataset ?? {}
    const part = design?.parts.find((p) => p.reference === reference)
    const wire = index === undefined ? undefined : wires?.[Number(index)]
    if (!probes || !view || (!part?.area && !wire)) {
      return
    }
    const subject: CardSubject = part
      ? { kind: "part", part: part.reference }
      : subjectOfWire(Number(index), wire!)
    if (isOpen(subject)) {
      changeOpen((cards) => cards.filter((c) => !isAbout(c, subject)))
      return
    }
    const card = { width: cardWidth, height: probes.height }
    const { x, y, scale } = view.view
    const inDrawing = (left: number, top: number): [number, number] => [
      (left - x) / scale,
      (top - y) / scale,
    ]
    const mouse = hover.position.current
    const beside = part
      ? placeBeside(onScreen(view.view, part.area!), card, view.size)
      : placeNear(mouse, card, view.size)
    const place = freePlace(
      beside,
      card,
      view.size,
      open.map(({ at: [left, top] }) => ({
        left: x + left * scale,
        top: y + top * scale,
      }))
    )
    const from: [number, number] = part
      ? [part.area![0] + part.area![2] / 2, part.area![1] + part.area![3] / 2]
      : pointOnWire(Number(index), items, inDrawing(mouse.x, mouse.y))
    changeOpen((cards) => [
      ...cards,
      { subject, at: inDrawing(place.left, place.top), from },
    ])
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:order-2">
      {hasToolbar && (
        <Toolbar name={name} view={view} undo={undo} redo={redo} lead={lead} />
      )}
      <div
        {...hover.handlers}
        className={cn(
          "relative min-h-0 flex-1 overflow-hidden bg-canvas",
          hasToolbar && "rounded-lg border"
        )}
      >
        <DesignCanvas
          svg={svg}
          name={name}
          design={design}
          view={view}
          layers={layers}
          linesPerMajor={linesPerMajor}
          selected={selected}
          hovered={hovered ?? null}
          litWires={litWires}
          onSelect={onSelect}
          onPick={probes && pick}
        />
        {probes &&
          hovered?.area &&
          view &&
          !isOpen({ kind: "part", part: hovered.reference }) && (
            <HoverCard
              key={hovered.reference}
              title={hovered.reference}
              subtitle={hovered.value || hovered.component}
              isWarned={probes.isWarned({
                kind: "part",
                part: hovered.reference,
              })}
              place={(card) =>
                placeBeside(onScreen(view.view, hovered.area!), card, view.size)
              }
            >
              {probes.about({ kind: "part", part: hovered.reference }, false)}
            </HoverCard>
          )}
        {probes &&
          hoveredWire &&
          hover.target &&
          view &&
          !isOpen(subjectOfWire(hover.target.wire!, hoveredWire)) && (
            <HoverCard
              key={hover.target.wire}
              title={hoveredWire.net ?? "Wire"}
              place={(card) => placeNear(hover.target!.at, card, view.size)}
            >
              {probes.about(
                subjectOfWire(hover.target.wire!, hoveredWire),
                false
              )}
            </HoverCard>
          )}
        {probes && design && view && (
          <ProbeCards
            cards={open}
            onChange={changeOpen}
            design={design}
            wires={probes.wires}
            view={view}
            about={probes.about}
            isWarned={probes.isWarned}
          />
        )}
        {/* On top of the drawing, so that it stays where it is. */}
        <div className="absolute inset-x-0 top-0 bg-card">{children}</div>
      </div>
      {foot}
    </main>
  )
}

const subjectOfWire = (wire: number, { net }: WireStretch): CardSubject => ({
  kind: "wire",
  wire,
  net,
})
