import { Info } from "lucide-react"
import { useRef, type ReactNode } from "react"

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"

/** What there is to know about one setting. The text is one or two short lines: a figure explains more. */
export interface Help {
  title: string
  text: string
  /** Made where the setting is, so that it can show what it is set to now. */
  figure?: ReactNode
  facts?: [name: string, value: string][]
}

/**
 * An i beside the name of a setting. Its card opens on hovering or pressing it. In a side panel that is from the edge of the
 * panel, over the drawing, so that it never covers the settings.
 */
export function HelpHint({ title, text, figure, facts = [] }: Help) {
  const trigger = useRef<HTMLButtonElement>(null)
  const anchor = {
    getBoundingClientRect() {
      const own = trigger.current!.getBoundingClientRect()
      const panel = trigger.current!.closest("aside")?.getBoundingClientRect()
      return panel ? new DOMRect(panel.left, own.top, 0, own.height) : own
    },
  }
  return (
    <Popover>
      <PopoverTrigger
        ref={trigger}
        openOnHover
        delay={250}
        aria-label={`Help: ${title}`}
        className="inline-grid size-5 shrink-0 cursor-help place-items-center rounded-full text-muted-foreground/60 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:text-primary"
      >
        <Info className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent
        side="left"
        align="start"
        sideOffset={10}
        anchor={anchor}
        className="w-72 gap-0 p-0"
      >
        <div className="space-y-1 p-3">
          <PopoverTitle>{title}</PopoverTitle>
          <p className="text-muted-foreground">{text}</p>
        </div>
        {figure && <div className="border-t bg-muted/40 p-3">{figure}</div>}
        {facts.length > 0 && (
          <dl className="flex flex-wrap gap-x-4 gap-y-1 border-t px-3 py-2">
            {facts.map(([name, value]) => (
              <div key={name} className="flex gap-1.5">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </PopoverContent>
    </Popover>
  )
}
