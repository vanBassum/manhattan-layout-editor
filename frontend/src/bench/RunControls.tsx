import { Play, Square, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  /** While a sweeper takes the bench through its range. */
  isSweeping: boolean
  /** Whether a plotter has points to clear. */
  hasPoints: boolean
  onRun: () => void
  onStop: () => void
  onClear: () => void
}

/**
 * Beside Save: Run measures the bench, along its sweepers when it has them, and is Stop meanwhile. Clear takes the
 * points out of every plotter.
 */
export function RunControls({
  isSweeping,
  hasPoints,
  onRun,
  onStop,
  onClear,
}: Props) {
  return (
    <div className="flex items-center gap-2">
      {isSweeping ? (
        <Button variant="outline" onClick={onStop}>
          <Square className="fill-current" />
          Stop
        </Button>
      ) : (
        <Button variant="outline" onClick={onRun}>
          <Play />
          Run
        </Button>
      )}
      <Button variant="outline" disabled={!hasPoints} onClick={onClear}>
        <Trash2 />
        Clear
      </Button>
    </div>
  )
}
