import { cn } from "cn"
import { Pin } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { WatchList } from "@/viewer/simulation/useWatchList"

/** Puts a reading in the Watch List, or takes it out. */
export function PinButton({
  name,
  watchList,
  className,
}: {
  /** Of the reading. */
  name: string
  watchList: WatchList
  className?: string
}) {
  const isPinned = watchList.names.includes(name)
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={`Pin ${name}`}
      aria-pressed={isPinned}
      title={isPinned ? `Unpin ${name}` : `Pin ${name}`}
      onClick={() => watchList.toggle(name)}
      className={cn(isPinned ? pinned : "text-muted-foreground", className)}
    >
      <Pin className="size-3" />
    </Button>
  )
}

export const pinned = "text-primary [&_svg]:fill-current"
