import { cn } from "cn"
import { Maximize2, Minimize2, X } from "lucide-react"
import type { HTMLAttributes, ReactNode } from "react"

import { NameField } from "@/bench/NameField"
import { IconButton } from "@/components/IconButton"

interface Props {
  title: string
  icon: ReactNode
  isMaximized: boolean
  /** While it is dragged or resized. */
  isActive: boolean
  onToggleMaximized: () => void
  /** Takes it off the bench; left out when it cannot go. */
  onRemove?: () => void
  /** Pointer handlers of the title bar, which moves the panel. */
  moveHandle: HTMLAttributes<HTMLElement>
  /** The part of the title that can be changed, at its start, such as V1 of "V1 · DC Source". */
  name?: {
    value: string
    taken: string[]
    onRename: ((name: string) => void) | null
  }
  /** How much larger its content is drawn than it is laid out: the zoom of the bench, for a drawing. 1 by default. */
  contentScale?: number
  /** What is on the panel. */
  children: ReactNode
}

/**
 * A panel on the bench: a white card with a title bar in a cool grey, darker than the bench, to drag it by. The board puts the resize grips around it. A double
 * click on the title, or the button, makes it fill the bench for a while.
 */
export function Panel({
  title,
  icon,
  isMaximized,
  isActive,
  onToggleMaximized,
  onRemove,
  moveHandle,
  contentScale = 1,
  name,
  children,
}: Props) {
  const canMove = !isMaximized
  return (
    <section
      aria-label={title}
      className={cn(
        "relative flex size-full flex-col overflow-hidden rounded-lg bg-card text-card-foreground ring-1 ring-foreground/10 transition-shadow",
        isActive && "shadow-lg"
      )}
    >
      <header
        {...(canMove ? moveHandle : {})}
        onDoubleClick={onToggleMaximized}
        className={cn(
          "flex h-9 shrink-0 touch-none items-center gap-2 border-b bg-title-bar pr-1.5 pl-3 select-none",
          canMove && "cursor-grab active:cursor-grabbing"
        )}
      >
        <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">
          {name ? (
            <>
              <NameField
                of={title}
                name={name.value}
                taken={name.taken}
                onRename={name.onRename}
              />
              {title.slice(name.value.length)}
            </>
          ) : (
            title
          )}
        </h2>
        {/* The button does not start a drag. */}
        <div
          className="flex items-center"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <IconButton
            label={isMaximized ? "Restore" : "Fill the bench"}
            onClick={onToggleMaximized}
            className="text-muted-foreground"
          >
            {isMaximized ? <Minimize2 /> : <Maximize2 />}
          </IconButton>
          {onRemove && (
            <IconButton
              label={`Remove ${title} from the bench`}
              onClick={onRemove}
              className="text-muted-foreground"
            >
              <X />
            </IconButton>
          )}
        </div>
      </header>
      {/* A container, so that what is on it can leave out details when it is small. */}
      <div className="[container-type:size] relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {contentScale === 1 ? (
          children
        ) : (
          // Laid out as at 100%, and drawn larger or smaller: so its own zoom stays as it is.
          <div
            className="absolute top-0 left-0 flex flex-col"
            style={{
              width: `${100 / contentScale}%`,
              height: `${100 / contentScale}%`,
              transform: `scale(${contentScale})`,
              transformOrigin: "0 0",
            }}
          >
            {children}
          </div>
        )}
      </div>
    </section>
  )
}
