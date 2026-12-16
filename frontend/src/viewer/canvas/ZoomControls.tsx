import { Maximize, Minus, Plus } from "lucide-react"

import { IconButton } from "@/components/IconButton"

interface Props {
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
}

export function ZoomControls({ onZoomIn, onZoomOut, onFit }: Props) {
  return (
    <div className="absolute right-3 bottom-3 flex rounded-md border bg-background">
      <IconButton label="Zoom out" onClick={onZoomOut}>
        <Minus />
      </IconButton>
      <IconButton label="Show everything" onClick={onFit}>
        <Maximize />
      </IconButton>
      <IconButton label="Zoom in" onClick={onZoomIn}>
        <Plus />
      </IconButton>
    </div>
  )
}
