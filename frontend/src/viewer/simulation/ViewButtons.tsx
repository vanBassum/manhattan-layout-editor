import { AudioLines, ChartSpline } from "lucide-react"

import { ToolbarButton } from "@/components/Toolbar"
import { SchematicIcon } from "@/shell/SchematicIcon"
import type { ResultView } from "@/viewer/simulation/analysis"

interface Props {
  view: ResultView
  /** Why there is no graph. Null when there can be one. */
  noGraph: string | null
  hasSpectrum: boolean
  onChange: (view: ResultView) => void
}

/** Looks at the same result in another way. */
export function ViewButtons({ view, noGraph, hasSpectrum, onChange }: Props) {
  const look = (own: ResultView) => ({
    isPressed: view === own,
    onClick: () => onChange(own),
  })
  return (
    <>
      <ToolbarButton name="Schematic" {...look("schematic")}>
        <SchematicIcon />
      </ToolbarButton>
      {/* A button that is off has no hint of its own. */}
      <span title={noGraph ?? undefined}>
        <ToolbarButton
          name="Graph"
          disabled={noGraph !== null}
          {...look("graph")}
        >
          <ChartSpline />
        </ToolbarButton>
      </span>
      {hasSpectrum && (
        <ToolbarButton name="Spectrum" {...look("spectrum")}>
          <AudioLines />
        </ToolbarButton>
      )}
    </>
  )
}
