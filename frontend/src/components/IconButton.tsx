import type { ComponentProps, ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

type Props = Omit<ComponentProps<typeof Button>, "aria-label" | "children"> & {
  label: string
  /** What the tooltip says, when that is more than the label. */
  hint?: string
  /** Where the tooltip comes. */
  hintSide?: "bottom" | "right"
  children: ReactNode
}

/** A button with only an icon. What it does is in its tooltip. */
export function IconButton({
  label,
  hint = label,
  hintSide = "bottom",
  children,
  ...props
}: Props) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={label} {...props} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={hintSide}>{hint}</TooltipContent>
    </Tooltip>
  )
}
