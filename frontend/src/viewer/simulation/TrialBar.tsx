import { Button } from "@/components/ui/button"
import { nameOf, targetOf, type CircuitEdit } from "@/viewer/edits"

interface Props {
  edits: CircuitEdit[]
  isPending: boolean
  onKeep: () => void
  onDiscard: () => void
}

/** Says that what is on the screen is not how the design was saved, and what is different. */
export function TrialBar({ edits, isPending, onKeep, onDiscard }: Props) {
  return (
    <div
      role="status"
      aria-label="Not saved"
      className="flex items-center gap-2 border-b border-dashed border-primary bg-accent px-3 py-1 text-xs text-accent-foreground"
    >
      <span className="font-medium">Not saved</span>
      <ul className="flex min-w-0 flex-1 flex-wrap gap-1">
        {edits.map((edit) => (
          <li
            key={targetOf(edit)}
            className="rounded border border-dashed border-primary px-1.5"
          >
            {nameOf(edit)}
          </li>
        ))}
        {edits.length === 0 && <li>What you change now is only tried.</li>}
      </ul>
      {edits.length > 0 && (
        <Button size="sm" onClick={onKeep} disabled={isPending}>
          Keep
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        onClick={onDiscard}
        disabled={isPending}
      >
        {edits.length > 0 ? "Discard" : "Stop"}
      </Button>
    </div>
  )
}
