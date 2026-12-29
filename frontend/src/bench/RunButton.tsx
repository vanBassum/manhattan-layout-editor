import { Play } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  onRun: () => void
}

/** Beside Save: measures the bench once, as it is set now. */
export function RunButton({ onRun }: Props) {
  return (
    <Button variant="outline" onClick={onRun}>
      <Play />
      Run
    </Button>
  )
}
