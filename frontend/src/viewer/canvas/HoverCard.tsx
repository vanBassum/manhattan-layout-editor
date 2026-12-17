import { TriangleAlert } from "lucide-react"
import { useRef, type ReactNode } from "react"

import { useElementSize, type Size } from "@/components/useElementSize"

const width = 232

interface Props {
  title: string
  subtitle?: string
  isWarned?: boolean
  /** Where it goes when it has this size. */
  place: (card: Size) => { left: number; top: number }
  children: ReactNode
}

/** More about what is pointed at, beside it in the drawing. The mouse goes through it, to what is behind it. */
export function HoverCard({
  title,
  subtitle,
  isWarned = false,
  place,
  children,
}: Props) {
  const card = useRef<HTMLDivElement>(null)
  const height = useElementSize(card)?.height
  const at = place({ width, height: height ?? 0 })

  return (
    <div
      ref={card}
      role="dialog"
      aria-label={title}
      style={{
        width,
        ...at,
        visibility: height === undefined ? "hidden" : undefined,
      }}
      className="pointer-events-none absolute z-10 rounded-lg bg-popover text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      <p className="flex items-center gap-1.5 border-b px-3 py-1.5">
        <span className="text-[13px] font-semibold">{title}</span>
        <span className="flex-1 truncate text-muted-foreground">
          {subtitle}
        </span>
        {isWarned && (
          <TriangleAlert aria-label="Warning" className="size-4 text-warning" />
        )}
      </p>
      <div className="px-3 pt-1 pb-2 *:min-h-5.5">{children}</div>
    </div>
  )
}
