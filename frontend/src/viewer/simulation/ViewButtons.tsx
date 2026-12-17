import { cn } from "cn"
import { AudioLines, ChartSpline } from "lucide-react"

import { ToolButton } from "@/components/ToolButton"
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
    "aria-pressed": view === own,
    className: cn(view === own && "bg-accent text-accent-foreground"),
    onClick: () => onChange(own),
  })
  return (
    <>
      <ToolButton name="Schematic" {...look("schematic")}>
        <SchematicIcon />
      </ToolButton>
      {/* A button that is off has no hint of its own. */}
      <span title={noGraph ?? undefined}>
        <ToolButton name="Graph" disabled={noGraph !== null} {...look("graph")}>
          <ChartSpline />
        </ToolButton>
      </span>
      {hasSpectrum && (
        <ToolButton name="Spectrum" {...look("spectrum")}>
          <AudioLines />
        </ToolButton>
      )}
    </>
  )
}
