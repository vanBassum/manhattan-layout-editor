import { Plus } from "lucide-react"

import { instruments, type Instrument } from "@/bench/instruments/supplies"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface Props {
  /** Why nothing can be put on the bench now; null when it can. */
  why: string | null
  onAdd: (instrument: Instrument) => void
}

/** The small button in the corner of the bench to put an instrument on it. Each can be there more than once. */
export function AddInstrument({ why, onAdd }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={why !== null}
        render={
          <Button
            variant="outline"
            size="sm"
            title={why ?? undefined}
            className="bg-card shadow-sm"
          >
            <Plus />
            Instrument
          </Button>
        }
      />
      <DropdownMenuContent align="end" side="top" className="w-48">
        {instruments.map((instrument) => (
          <DropdownMenuItem key={instrument} onClick={() => onAdd(instrument)}>
            {instrument}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
