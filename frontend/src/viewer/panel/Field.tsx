import type { ReactNode } from "react"

/** A fact with its name in front of it. */
export function Field({
  name,
  children,
}: {
  name: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-7 items-center gap-2">
      <span className="w-[68px] shrink-0 text-muted-foreground">{name}</span>
      <div className="min-w-0 flex-1 wrap-break-word">{children}</div>
    </div>
  )
}
