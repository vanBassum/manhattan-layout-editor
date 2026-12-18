import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"

import { Button } from "@/components/ui/button"

/**
 * The bar above a drawing or a graph. `lead` comes first, apart from the rest; `end` is at the right. Buttons are
 * `ToolbarButton`s, and a menu opens from one.
 */
export function Toolbar({
  label,
  lead,
  end,
  children,
}: {
  label: string
  lead?: ReactNode
  end?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className="no-scrollbar flex shrink-0 items-center overflow-x-auto rounded-lg border bg-card p-1.5 md:gap-0.5"
    >
      {lead && (
        <>
          {lead}
          <ToolbarDivider />
        </>
      )}
      {children}
      {end && (
        <>
          <div className="ml-auto" />
          <ToolbarDivider />
          {end}
        </>
      )}
    </div>
  )
}

type Props = Omit<ComponentProps<typeof Button>, "children"> & {
  name: string
  /** For a button that is on or off; it looks pressed while on. */
  isPressed?: boolean
  children: ReactNode
}

/** A button of a toolbar: what it does is under its icon. */
export function ToolbarButton({
  name,
  isPressed,
  children,
  className,
  ...props
}: Props) {
  return (
    <Button
      variant="ghost"
      aria-pressed={isPressed}
      className={cn(
        "h-12 min-w-14 flex-col gap-1 px-1.5 text-2xs leading-none font-normal aria-expanded:bg-accent aria-expanded:text-accent-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground max-md:min-w-11 [&_svg]:size-[18px]!",
        className
      )}
      {...props}
    >
      {children}
      {name}
    </Button>
  )
}

export const ToolbarDivider = () => (
  <div className="mx-1 h-9 w-px shrink-0 bg-border" />
)
