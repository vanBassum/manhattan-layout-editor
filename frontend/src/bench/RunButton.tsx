import { Play } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  /** While something else measures the bench. */
  isDisabled: boolean
  onRun: () => void
}

/** Beside Save: measures the bench once, as it is set now. */
export function RunButton({ isDisabled, onRun }: Props) {
  return (
    <Button variant="outline" disabled={isDisabled} onClick={onRun}>
      <Play />
      Run
    </Button>
  )
}
