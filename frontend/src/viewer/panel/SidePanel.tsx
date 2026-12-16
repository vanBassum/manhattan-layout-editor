import { cn } from "cn"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { CSSProperties, ReactNode } from "react"

import { IconButton } from "@/components/IconButton"
import { useStored } from "@/settings/useStored"
import { ResizeHandle } from "@/viewer/panel/ResizeHandle"

interface Props {
  side: "left" | "right"
  title: string
  count?: number
  /** More about what is in it. */
  badge?: ReactNode
  /** In pixels, until somebody changes it. */
  initialWidth: number
  children: ReactNode
}

interface Shape {
  width: number
  isFolded: boolean
}

/**
 * A column beside the drawing. It can be made wider, and folds to a strip with its title. On a phone there is no
 * beside: there it is a block under the drawing, as wide as the screen.
 */
export function SidePanel({
  side,
  title,
  count,
  badge,
  initialWidth,
  children,
}: Props) {
  const [stored, changeShape] = useStored<Shape | null>(`panel.${side}`, null)
  const { width, isFolded } = stored ?? { width: initialWidth, isFolded: false }
  const [Outward, Inward] =
    side === "left" ? [ChevronLeft, ChevronRight] : [ChevronRight, ChevronLeft]
  const fold = (folded: boolean) =>
    changeShape(() => ({ width, isFolded: folded }))

  return (
    <>
      {isFolded && (
        <button
          type="button"
          aria-label={`Show ${title}`}
          onClick={() => fold(false)}
          className={cn(
            "hidden w-7 shrink-0 flex-col items-center gap-3 rounded-lg border bg-card py-3 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 md:flex",
            side === "left" ? "order-1" : "order-3"
          )}
        >
          <Inward className="size-4" />
          <span className="text-[11px] font-semibold tracking-wider uppercase [writing-mode:vertical-rl]">
            {title}
          </span>
        </button>
      )}
      <aside
        aria-label={title}
        style={{ "--width": `${width}px` } as CSSProperties}
        className={cn(
          "relative flex shrink-0 flex-col rounded-lg border bg-card md:w-(--width)",
          side === "left" ? "md:order-1" : "md:order-3",
          isFolded && "md:hidden"
        )}
      >
        <header className="flex h-11 shrink-0 items-center gap-2 border-b pr-2 pl-3.5">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          {count !== undefined && (
            <span className="text-xs text-muted-foreground">{count}</span>
          )}
          {badge}
          <IconButton
            label={`Hide ${title}`}
            className="ml-auto text-muted-foreground max-md:hidden"
            onClick={() => fold(true)}
          >
            <Outward />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 md:overflow-y-auto">{children}</div>
        <ResizeHandle
          side={side}
          label={`Width of ${title}`}
          width={width}
          onResize={(newWidth) =>
            changeShape(() => ({ width: newWidth, isFolded }))
          }
        />
      </aside>
    </>
  )
}
