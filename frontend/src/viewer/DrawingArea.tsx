import { cn } from "cn"
import { useRef, type ReactNode } from "react"

import { useStored } from "@/settings/useStored"
import { DesignCanvas } from "@/viewer/canvas/DesignCanvas"
import { useView } from "@/viewer/canvas/useView"
import type { Place } from "@/viewer/canvas/viewport"
import type { Design, DrawingName } from "@/viewer/design"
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
  /**
   * False: only the drawing, edge to edge, as in a panel on the bench. Zooming and moving go on with the mouse and
   * the keys.
   */
  hasToolbar?: boolean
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
  hasToolbar = true,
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
  useShortcuts({
    undo: undo.take,
    redo: redo.take,
    escape: () => onSelect(null),
    fit: view?.fit,
  })

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:order-2">
      {hasToolbar && (
        <Toolbar name={name} view={view} undo={undo} redo={redo} />
      )}
      <div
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
          onSelect={onSelect}
        />
        {/* On top of the drawing, so that it stays where it is. */}
        <div className="absolute inset-x-0 top-0 bg-card">{children}</div>
      </div>
    </main>
  )
}
