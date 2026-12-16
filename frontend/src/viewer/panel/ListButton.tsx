import { cn } from "cn"
import type { ComponentProps } from "react"

/** One line in a list of the panel, to pick. */
export function ListButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full items-baseline justify-between gap-3 rounded-md px-1.5 py-0.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 aria-[current=true]:bg-muted aria-[current=true]:font-medium",
        className
      )}
      {...props}
    />
  )
}
