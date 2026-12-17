import { useMemo, useRef, type ReactNode } from "react"

import { useStored } from "@/settings/useStored"
import { DesignCanvas } from "@/viewer/canvas/DesignCanvas"
import { placeBeside, placeNear } from "@/components/cardPlace"
import { HoverCard } from "@/viewer/canvas/HoverCard"
import { useHover } from "@/viewer/canvas/useHover"
import { useView } from "@/viewer/canvas/useView"
import { onScreen, type Place } from "@/viewer/canvas/viewport"
import type { Design, DrawingName, WireStretch } from "@/viewer/design"
import { useLayers } from "@/viewer/layers"
import type { Selected, Selection } from "@/viewer/selection"
import { Toolbar, type Step } from "@/viewer/Toolbar"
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
  /** What to say about a part that is pointed at. Left out: pointing does nothing. */
  aboutPart?: (reference: string) => ReactNode
  /** The stretches of wire that can be pointed at, and what to say about one. */
  wires?: WireStretch[]
  aboutWire?: (wire: WireStretch) => ReactNode
  /** Messages about the drawing. */
  children: ReactNode
}

/** The drawing with its toolbar. Each drawing of each project keeps its own place. */
export function DrawingArea({
  projectId,
  name,
  design,
  selected,
  onSelect,
  undo,
  redo,
  aboutPart,
  wires,
  aboutWire,
  children,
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
  const hovered = aboutPart
    ? design?.parts.find(({ reference }) => reference === hover.target?.part)
    : undefined
  const hoveredWire =
    hover.target?.wire != null ? wires?.[hover.target.wire] : undefined
  const litPart = hovered?.reference
  const litWire = hoveredWire && hover.target?.wire
  const litWires = useMemo(
    () =>
      (wires ?? []).flatMap(({ parts }, index) =>
        index === litWire || (litPart && parts.includes(litPart))
          ? [index]
          : []
      ),
    [wires, litPart, litWire]
  )
  useShortcuts({
    undo: undo.take,
    redo: redo.take,
    escape: () => onSelect(null),
    fit: view?.fit,
  })

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:order-2">
      <Toolbar name={name} view={view} undo={undo} redo={redo} />
      <div
        {...hover.handlers}
        className="relative min-h-0 flex-1 overflow-hidden rounded-lg border bg-canvas"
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
        />
        {hovered?.area && view && (
          <HoverCard
            key={hovered.reference}
            title={hovered.reference}
            subtitle={hovered.value || hovered.component}
            place={(card) =>
              placeBeside(onScreen(view.view, hovered.area!), card, view.size)
            }
          >
            {aboutPart!(hovered.reference)}
          </HoverCard>
        )}
        {hoveredWire && hover.target && view && (
          <HoverCard
            key={hover.target.wire}
            title={hoveredWire.net ?? "Wire"}
            place={(card) => placeNear(hover.target!.at, card, view.size)}
          >
            {aboutWire?.(hoveredWire)}
          </HoverCard>
        )}
        {/* On top of the drawing, so that it stays where it is. */}
        <div className="absolute inset-x-0 top-0 bg-card">{children}</div>
      </div>
    </main>
  )
}
