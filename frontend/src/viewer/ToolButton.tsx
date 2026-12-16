import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"

import { Button } from "@/components/ui/button"

type Props = Omit<ComponentProps<typeof Button>, "children"> & {
  name: string
  children: ReactNode
}

/** A button of the toolbar: what it does is under its icon. */
export function ToolButton({ name, children, className, ...props }: Props) {
  return (
    <Button
      variant="ghost"
      className={cn(
        "h-12 min-w-14 flex-col gap-1 px-1.5 text-[11px] leading-none font-normal aria-expanded:bg-accent aria-expanded:text-accent-foreground max-md:min-w-11 [&_svg]:size-[18px]!",
        className
      )}
      {...props}
    >
      {children}
      {name}
    </Button>
  )
}
