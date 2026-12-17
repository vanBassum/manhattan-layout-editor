import { Play, X } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  /** How many values both parameters have. Null when that is not known. */
  points: { x: number; traces: number } | null
  progress: { done: number; total: number } | null
  /** Null when it cannot run now. */
  onRun: (() => void) | null
  onCancel: () => void
}

/** Starts the sweep, and says how much it is and how far. */
export function RunButton({ points, progress, onRun, onCancel }: Props) {
  if (progress) {
    const { done, total } = progress
    return (
      <div className="space-y-1.5 border-b p-3">
        <div className="flex items-center justify-between text-[13px] text-muted-foreground">
          <span role="status">
            {total > 0 ? `${done} of ${total}` : "Starting"}
          </span>
          <Button size="sm" variant="outline" onClick={onCancel}>
            <X />
            Cancel
          </Button>
        </div>
        <progress
          aria-label="Progress of the sweep"
          value={done}
          max={total || 1}
          className="h-1.5 w-full accent-primary"
        />
      </div>
    )
  }
  return (
    <div className="space-y-1.5 border-b p-3">
      {points && (
        <p className="text-center text-xs text-muted-foreground">
          {points.traces > 1
            ? `${points.x} points × ${points.traces} traces = ${points.x * points.traces} simulations`
            : `${points.x} simulations`}
        </p>
      )}
      <Button className="w-full" disabled={!onRun} onClick={() => onRun?.()}>
        <Play />
        Run sweep
      </Button>
    </div>
  )
}
