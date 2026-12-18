import { cn } from "cn"
import type { ReactNode } from "react"

import { HelpButton, useHelpPart } from "@/components/ContextHelp"

/**
 * A setting or fact with its name in front of it. Every name is as wide, and at the end there is always room for the
 * help or one button, so that the fields of a panel begin and end at the same place. When the help of its section
 * explains a part with its name, it has an i for it, and that part lights up there while somebody is on the field.
 */
export function Field({
  name,
  action,
  isRight = false,
  children,
}: {
  name: string
  /** A small button at the end, where others have their help. */
  action?: ReactNode
  /** Values below each other that are there to read. */
  isRight?: boolean
  children: ReactNode
}) {
  const helpPart = useHelpPart(name)
  return (
    <div className="flex min-h-8 items-center gap-2" {...helpPart}>
      <span className="w-label shrink-0 text-muted-foreground">{name}</span>
      <div
        className={cn(
          "min-w-0 flex-1 wrap-break-word",
          isRight && "text-right tabular-nums"
        )}
      >
        {children}
      </div>
      {!isRight && (
        <span className="-ml-1 grid size-5 shrink-0 place-items-center">
          {helpPart ? <HelpButton part={name} /> : action}
        </span>
      )}
    </div>
  )
}
