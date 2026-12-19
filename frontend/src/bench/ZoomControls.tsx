import { Scan, ZoomIn, ZoomOut } from "lucide-react"

import { IconButton } from "@/components/IconButton"
import { Button } from "@/components/ui/button"
import { zoomLevels } from "@/bench/view"

interface Props {
  /** 1 is 100%. */
  scale: number
  onZoomOut: () => void
  onZoomIn: () => void
  /** Back to 100%. */
  onReset: () => void
  /** Everything on the bench in view. */
  onFit: () => void
}

/** How far the bench is zoomed, with the buttons to change it: small, in a corner over the bench. */
export function ZoomControls({
  scale,
  onZoomOut,
  onZoomIn,
  onReset,
  onFit,
}: Props) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-card p-0.5 text-card-foreground shadow-sm ring-1 ring-foreground/10">
      <IconButton
        label="Zoom out"
        disabled={scale <= zoomLevels[0]}
        onClick={onZoomOut}
      >
        <ZoomOut />
      </IconButton>
      <Button
        variant="ghost"
        aria-label="Zoom to 100%"
        title="Zoom to 100%"
        onClick={onReset}
        className="w-14 px-0 tabular-nums"
      >
        {Math.round(scale * 100)}%
      </Button>
      <IconButton
        label="Zoom in"
        disabled={scale >= zoomLevels.at(-1)!}
        onClick={onZoomIn}
      >
        <ZoomIn />
      </IconButton>
      <IconButton label="Fit" hint="Everything in view" onClick={onFit}>
        <Scan />
      </IconButton>
    </div>
  )
}
