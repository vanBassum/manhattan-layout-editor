import { quantity } from "@/components/quantity"
import { Button } from "@/components/ui/button"
import type { SpectrumProblem } from "@/viewer/simulation/transient/spectrum/spectrum"

interface Props {
  problem: SpectrumProblem
  /** Null when nothing can be changed. */
  onChange: ((update: { stop?: number; maxStep?: number }) => void) | null
}

/** Why there is no spectrum, or no distortion in it, with what solves that. It never happens by itself. */
export function SpectrumProblemBar({
  problem: { message, stop, maxStep },
  onChange,
}: Props) {
  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1.5 text-[13px]"
    >
      <span className="text-warning">{message}</span>
      {onChange && stop != null && (
        <Button variant="outline" size="sm" onClick={() => onChange({ stop })}>
          Set Stop to {quantity(stop, "s", 4)}
        </Button>
      )}
      {onChange && maxStep != null && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange({ maxStep })}
        >
          Set Max step to {quantity(maxStep, "s")}
        </Button>
      )}
    </div>
  )
}
