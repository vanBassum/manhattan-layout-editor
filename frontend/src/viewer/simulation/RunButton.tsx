import { Play, X } from "lucide-react"
import { useEffect, useEffectEvent } from "react"

import { Button } from "@/components/ui/button"
import { HeaderAction } from "@/shell/HeaderAction"

interface Props {
  /** Null when it does not run. */
  progress: { done: number; total: number } | null
  canRun: boolean
  onRun: () => void
  onCancel: () => void
}

/** Starts an analysis that takes a while, also with Ctrl+Enter. It is beside Save, and says how far it is. */
export function RunButton({ progress, canRun, onRun, onCancel }: Props) {
  // After what is being typed was set: that counts as well.
  const run = useEffectEvent(() => canRun && onRun())
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur()
        setTimeout(() => run())
      }
    }
    window.addEventListener("keydown", onKeyDown, { capture: true })
    return () =>
      window.removeEventListener("keydown", onKeyDown, { capture: true })
  }, [])

  return (
    <HeaderAction>
      {progress ? (
        <Button
          variant="outline"
          aria-label="Cancel"
          className="relative overflow-hidden tabular-nums"
          onClick={onCancel}
        >
          <span
            role="progressbar"
            aria-valuenow={progress.done}
            aria-valuemax={progress.total}
            className="absolute inset-y-0 left-0 bg-accent transition-[width]"
            style={{
              width: `${(100 * progress.done) / (progress.total || 1)}%`,
            }}
          />
          <X className="relative" />
          <span className="relative">
            {progress.total > 0
              ? `${progress.done} of ${progress.total}`
              : "Starting"}
          </span>
        </Button>
      ) : (
        <Button
          variant="outline"
          title="Run (Ctrl+Enter)"
          disabled={!canRun}
          onClick={onRun}
        >
          <Play />
          Run
        </Button>
      )}
    </HeaderAction>
  )
}
