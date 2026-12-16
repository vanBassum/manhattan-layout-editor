import { cn } from "cn"
import type { ComponentProps } from "react"

/** One line in a list of a panel, to pick. */
export function ListButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-[26px] w-full items-center justify-between gap-3 rounded-md border border-transparent px-1.5 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 enabled:hover:bg-muted aria-[current=true]:border-primary aria-[current=true]:bg-accent",
        className
      )}
      {...props}
    />
  )
}
