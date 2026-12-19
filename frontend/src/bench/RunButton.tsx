import { Play, Square } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  isRunning: boolean
  onToggle: () => void
}

/** Beside Save: while it runs, the bench is measured again after every change. */
export function RunButton({ isRunning, onToggle }: Props) {
  return (
    <Button variant="outline" aria-pressed={isRunning} onClick={onToggle}>
      {isRunning ? <Square className="fill-current" /> : <Play />}
      {isRunning ? "Stop" : "Run"}
    </Button>
  )
}
