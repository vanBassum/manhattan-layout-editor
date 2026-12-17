import { cn } from "cn"
import type { ReactNode } from "react"

import { HelpHint, type Help } from "@/components/HelpHint"

/** A fact with its name in front of it. */
export function Field({
  name,
  help,
  isRight = false,
  children,
}: {
  name: string
  help?: Help
  /** Values below each other that are there to read. */
  isRight?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-h-7 items-center gap-2 has-[input]:py-1">
      <span className="flex w-[68px] shrink-0 items-center gap-0.5 text-muted-foreground">
        {name}
        {help && <HelpHint {...help} />}
      </span>
      <div
        className={cn(
          "min-w-0 flex-1 wrap-break-word",
          isRight && "text-right tabular-nums"
        )}
      >
        {children}
      </div>
    </div>
  )
}
