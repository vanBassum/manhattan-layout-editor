import { cn } from "cn"
import type { ReactNode } from "react"

import { HelpHint, type Help } from "@/components/HelpHint"

/** A part of a View menu, under its name. Each part but the first has a line above it. */
export function MenuSection({
  title,
  help,
  children,
}: {
  title: string
  help?: Help
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="space-y-1 border-t pt-2 pb-1 first:border-t-0 first:pt-0"
    >
      <h3 className="flex min-h-5 items-center gap-0.5 font-semibold">
        {title}
        {help && <HelpHint {...help} />}
      </h3>
      {children}
    </section>
  )
}

/** Something to show or not in a View menu. When it cannot be now, it is grey, with `why` in its hint. */
export function MenuCheck({
  text,
  isOn,
  why,
  onToggle,
  end,
}: {
  text: string
  isOn: boolean
  why?: string
  onToggle: () => void
  /** A setting of it after the name, such as how strong it is. */
  end?: ReactNode
}) {
  return (
    <div className="flex min-h-7 items-center gap-2">
      <label
        title={why}
        className={cn(
          "flex flex-1 items-center gap-2",
          why ? "text-muted-foreground" : "cursor-pointer"
        )}
      >
        <input
          type="checkbox"
          checked={isOn}
          disabled={why !== undefined}
          onChange={onToggle}
          className="size-4 accent-primary"
        />
        {text}
      </label>
      {end}
    </div>
  )
}

/** A short line in a View menu that says what else there is. */
export const MenuNote = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground">{children}</p>
)
