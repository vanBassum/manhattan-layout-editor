import { memo, type CSSProperties, type RefObject } from "react"

import { DrawingLayer } from "@/viewer/canvas/DrawingLayer"
import { Grid } from "@/viewer/canvas/Grid"
import { PinLayer } from "@/viewer/canvas/PinLayer"
import { Rulers } from "@/viewer/canvas/Rulers"
import { useGestures } from "@/viewer/canvas/useGestures"
import type { View } from "@/viewer/canvas/useView"
import type { Design, DesignPart, DrawingName } from "@/viewer/design"
import { isSolid, viewOfLayer, type LayerViews } from "@/viewer/layers"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  svg: RefObject<SVGSVGElement | null>
  name: DrawingName
  /** Undefined while it is loading. */
  design: Design | undefined
  view: View | null
  layers: LayerViews
  linesPerMajor: number
  selected: Selected | null
  /** The part that is looked at, with everything it is connected to. */
  hovered: DesignPart | null
  /** The stretches of wire that light up, by their place in the list. */
  litWires: number[]
  onSelect: (selection: Selection | null) => void
  /** In place of selecting something. */
  onPick?: (target: Element) => void
}

/** Larger is not easier to read, and leaves less room for the others. */
const maxReadingPixels = 13

const labels: Record<DrawingName, string> = {
  schematic: "Schematic",
  board: "PCB",
  simulation: "Simulation",
}

/** The drawing, to move around in and to pick things from. */
export function DesignCanvas({
  svg,
  name,
  design,
  view,
  layers,
  linesPerMajor,
  selected,
  hovered,
  litWires,
  onSelect,
  onPick,
}: Props) {
  const gestures = useGestures(
    svg,
    (update) => view?.move(update),
    (target) => (onPick ? onPick(target) : onSelect(selectionAt(target)))
  )
  const grid = viewOfLayer(layers, "grid")
  const bodyText = isSolid(viewOfLayer(layers, "components"))
    ? undefined
    : "var(--foreground)"

  return (
    <svg
      ref={svg}
      role="group"
      aria-label={labels[name]}
      className="size-full touch-none font-medium select-none"
      {...gestures}
    >
      {view && grid.isVisible && (
        <Grid
          view={view.view}
          size={view.size}
          linesPerMajor={linesPerMajor}
          hasAxes={name === "board"}
          opacity={grid.opacity}
        />
      )}
      {view && design && (
        <g
          data-testid="view"
          style={{ "--body-text": bodyText } as CSSProperties}
          transform={`translate(${view.view.x} ${view.view.y}) scale(${view.view.scale})`}
        >
          <PartAreas parts={design.parts} />
          <DrawingLayer
            items={design.drawing.items}
            layers={layers}
            part={selected?.part?.reference ?? null}
            net={selected?.net ?? null}
            hovered={hovered}
            litWires={litWires}
            maxReadingSize={maxReadingPixels / view.view.scale}
          />
          <PinLayer
            parts={design.parts}
            net={selected?.net ?? null}
            pin={selected?.pin ?? null}
          />
        </g>
      )}
      {view && name === "board" && <Rulers view={view.view} size={view.size} />}
    </svg>
  )
}

/** A symbol is mostly lines. This makes the space between them part of it. */
const PartAreas = memo(function PartAreas({ parts }: { parts: DesignPart[] }) {
  return parts.map(
    ({ reference, area }) =>
      area && (
        <rect
          key={reference}
          x={area[0]}
          y={area[1]}
          width={area[2]}
          height={area[3]}
          fill="transparent"
          data-part={reference}
          className="cursor-pointer"
        />
      )
  )
})

function selectionAt(target: Element): Selection | null {
  const { part, pin, net } =
    target.closest<SVGElement>("[data-part], [data-net]")?.dataset ?? {}
  if (part !== undefined) {
    return pin !== undefined
      ? { kind: "pin", part, pin }
      : { kind: "part", part }
  }
  return net !== undefined ? { kind: "net", net } : null
}
