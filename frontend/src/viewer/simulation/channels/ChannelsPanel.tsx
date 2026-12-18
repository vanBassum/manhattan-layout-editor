import { cn } from "cn"
import { ChevronDown, Plus } from "lucide-react"
import type { ReactNode } from "react"

import { IconButton } from "@/components/IconButton"
import { useStored } from "@/settings/useStored"

interface Props {
  count: number
  /** One of the channels, by its place. */
  card: (index: number, isOpen: boolean, onOpen: () => void) => ReactNode
  /** Null when nothing can be changed. Left out when there is nothing to add. */
  onAdd?: (() => void) | null
  /** Before the channels: what is along x, when that can be chosen. */
  lead?: (isOpen: boolean, onOpen: () => void) => ReactNode
}

/** The backend takes no more. */
const maxChannels = 8

/** What is looked at, and how each of those looks. They fold together. */
export function ChannelsPanel({ count, card, onAdd, lead }: Props) {
  const [isOpen, changeIsOpen] = useStored("sweep.channels-open", true)
  return (
    <section
      aria-label="Channels"
      className="flex max-h-56 shrink-0 items-start gap-1.5 overflow-y-auto border-t p-1.5"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-start gap-1.5">
        {lead?.(isOpen, () => changeIsOpen(() => true))}
        {Array.from({ length: count }, (_, k) =>
          card(k, isOpen, () => changeIsOpen(() => true))
        )}
      </div>
      <div
        className={cn("flex gap-1", isOpen ? "flex-col" : "flex-row-reverse")}
      >
        <IconButton
          label={isOpen ? "Fold the channels" : "Unfold the channels"}
          aria-expanded={isOpen}
          className="text-muted-foreground"
          onClick={() => changeIsOpen((open) => !open)}
        >
          <ChevronDown className={cn(!isOpen && "-rotate-90")} />
        </IconButton>
        {count < maxChannels && onAdd !== undefined && (
          <IconButton
            label="Add a channel"
            variant="outline"
            disabled={!onAdd}
            onClick={() => onAdd?.()}
          >
            <Plus />
          </IconButton>
        )}
      </div>
    </section>
  )
}
