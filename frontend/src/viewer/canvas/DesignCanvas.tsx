import { memo, useRef, useState } from "react"

import { DrawingLayer } from "@/viewer/canvas/DrawingLayer"
import { PinLayer } from "@/viewer/canvas/PinLayer"
import { useElementSize } from "@/viewer/canvas/useElementSize"
import { useGestures } from "@/viewer/canvas/useGestures"
import { fitTo, zoomAt, type Viewport } from "@/viewer/canvas/viewport"
import { ZoomControls } from "@/viewer/canvas/ZoomControls"
import type { Design, DesignPart, Side } from "@/viewer/design"
import type { Selected, Selection } from "@/viewer/selection"

interface Props {
  side: Side
  /** Undefined while it is loading. Where the user was looking is kept. */
  design: Design | undefined
  selected: Selected | null
  onSelect: (selection: Selection | null) => void
}

/** The drawing, to move around in and to pick things from. */
export function DesignCanvas({ side, design, selected, onSelect }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const size = useElementSize(svg)

  // Each side has its own place. Without one the whole drawing is in view, also when it grows.
  const [views, setViews] = useState<Partial<Record<Side, Viewport>>>({})
  const fitted = design && size && fitTo(design.drawing.bounds, size)
  const view = views[side] ?? fitted

  const move = (update: (view: Viewport) => Viewport) =>
    setViews((current) => {
      const from = current[side] ?? fitted
      return from ? { ...current, [side]: update(from) } : current
    })
  const gestures = useGestures(svg, move, (target) =>
    onSelect(selectionAt(target))
  )
  const zoom = (factor: number) =>
    move((from) =>
      zoomAt(from, { x: size!.width / 2, y: size!.height / 2 }, factor)
    )

  return (
    <div className="relative size-full">
      <svg
        ref={svg}
        role="group"
        aria-label={side === "schematic" ? "Schematic" : "Board"}
        className="size-full touch-none font-medium select-none"
        {...gestures}
      >
        {design && view && (
          <g
            data-testid="view"
            transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
          >
            <PartAreas parts={design.parts} />
            <DrawingLayer
              items={design.drawing.items}
              part={selected?.part?.reference ?? null}
              net={selected?.net ?? null}
            />
            <PinLayer
              parts={design.parts}
              net={selected?.net ?? null}
              pin={selected?.pin ?? null}
            />
          </g>
        )}
      </svg>
      <ZoomControls
        onZoomIn={() => zoom(1.4)}
        onZoomOut={() => zoom(1 / 1.4)}
        onFit={() => setViews((current) => ({ ...current, [side]: undefined }))}
      />
    </div>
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
