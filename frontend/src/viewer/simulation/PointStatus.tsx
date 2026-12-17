import { X } from "lucide-react"
import type { ReactNode } from "react"

import { IconButton } from "@/components/IconButton"

interface Props {
  /** Where the point is, such as "RV1 41 %, 75 °C". */
  text: string
  /** What else there is to know about what shows. */
  children?: ReactNode
  /** What shows after letting go, such as "Back to the operating point". */
  backLabel: string
  onBack: () => void
}

/** Which point of a graph the schematic shows. */
export function PointStatus({ text, children, backLabel, onBack }: Props) {
  return (
    <>
      <span>
        At{" "}
        <strong className="font-medium text-foreground tabular-nums">
          {text}
        </strong>
      </span>
      {children}
      <IconButton label={backLabel} size="icon-xs" onClick={onBack}>
        <X />
      </IconButton>
    </>
  )
}
