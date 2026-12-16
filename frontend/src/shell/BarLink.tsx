import { cn } from "cn"
import { Link, type LinkProps } from "react-router"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

type Props = Pick<LinkProps, "to" | "state" | "children"> & {
  label: string
  /** Whether what it leads to is on the screen. */
  isCurrent: boolean
}

/** A link of the navigation bar: an icon, with its name beside it when pointed at. */
export function BarLink({ label, isCurrent, to, state, children }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Link to={to} state={state} />}
        aria-label={label}
        aria-current={isCurrent ? "page" : undefined}
        className={cn(
          "flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-5",
          isCurrent &&
            "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
        )}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}
