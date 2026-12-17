import { cn } from "cn"
import {
  Crosshair,
  Eye,
  Grid2x2,
  Maximize,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react"

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ToolButton } from "@/viewer/ToolButton"
import type { Step } from "@/viewer/Toolbar"

/** How the curves are drawn. */
export interface ChartOptions {
  isLogX: boolean
  isLogY: boolean
  hasGrid: boolean
  hasPoints: boolean
}

interface Props {
  options: ChartOptions
  onToggle: (option: keyof ChartOptions) => void
  onFit: () => void
  /** By a factor, above 1 to see more. */
  onZoom: (factor: number) => void
  hasCursors: boolean
  /** Null when there is nothing to put them in. */
  onCursors: (() => void) | null
  undo: Step
  redo: Step
}

const choices = [
  ["isLogY", "Logarithmic y-axis"],
  ["isLogX", "Logarithmic x-axis"],
  ["hasPoints", "A dot on every point"],
] as const

export function SweepToolbar({
  options,
  onToggle,
  onFit,
  onZoom,
  hasCursors,
  onCursors,
  undo,
  redo,
}: Props) {
  return (
    <div
      role="toolbar"
      aria-label="View"
      className="no-scrollbar flex shrink-0 items-center overflow-x-auto rounded-lg border bg-card p-1.5 md:gap-0.5"
    >
      <ToolButton name="Fit" onClick={onFit}>
        <Maximize />
      </ToolButton>
      <ToolButton name="Zoom out" onClick={() => onZoom(1.4)}>
        <ZoomOut />
      </ToolButton>
      <ToolButton name="Zoom in" onClick={() => onZoom(1 / 1.4)}>
        <ZoomIn />
      </ToolButton>
      <ToolButton
        name="Cursors"
        aria-pressed={hasCursors}
        className={cn(hasCursors && "bg-accent text-accent-foreground")}
        disabled={!onCursors}
        onClick={() => onCursors?.()}
      >
        <Crosshair />
      </ToolButton>
      <Divider />
      <ToolButton
        name="Undo"
        title={undo.summary && `Undo: ${undo.summary}`}
        disabled={!undo.take}
        onClick={undo.take}
      >
        <Undo2 />
      </ToolButton>
      <ToolButton
        name="Redo"
        title={redo.summary && `Redo: ${redo.summary}`}
        disabled={!redo.take}
        onClick={redo.take}
      >
        <Redo2 />
      </ToolButton>
      <div className="ml-auto" />
      <Divider />
      <ToolButton
        name="Grid"
        aria-pressed={options.hasGrid}
        className={cn(!options.hasGrid && "text-muted-foreground")}
        onClick={() => onToggle("hasGrid")}
      >
        <Grid2x2 />
      </ToolButton>
      <Popover>
        <PopoverTrigger
          render={<ToolButton name="View">{<Eye />}</ToolButton>}
        />
        <PopoverContent align="end" className="w-60 gap-1">
          {choices.map(([option, text]) => (
            <label
              key={option}
              className="flex min-h-7 cursor-pointer items-center gap-2"
            >
              <input
                type="checkbox"
                checked={options[option]}
                onChange={() => onToggle(option)}
                className="size-4 accent-primary"
              />
              {text}
            </label>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  )
}

const Divider = () => <div className="mx-1 h-9 w-px bg-border" />
