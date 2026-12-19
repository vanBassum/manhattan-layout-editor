import { Plus } from "lucide-react"

import { instrumentKinds, type SupplyKind } from "@/bench/instruments/supplies"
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
  onAdd: (kind: SupplyKind) => void
}

/** The small button in the corner of the bench to put an instrument on it. Every kind can be there more than once. */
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
        {instrumentKinds.map(({ kind, name }) => (
          <DropdownMenuItem key={kind} onClick={() => onAdd(kind)}>
            {name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
