import { Popover } from "@base-ui/react/popover"
import { cn } from "cn"
import { Info, Pin, X } from "lucide-react"
import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { IconButton } from "@/components/IconButton"
import { PopoverContent, PopoverTitle } from "@/components/ui/popover"

/** One setting in a section, under the name its field has. */
export interface HelpPart {
  name: string
  /** One or two short lines. */
  text: string
  /** Shown in place of the figure of the section while this part is lit. */
  figure?: ReactNode
  facts?: [name: string, value: string][]
}

/** What there is to know about a section of a panel: a figure first, then short texts. */
export interface SectionHelp {
  title: string
  text: string
  /** Drawn with the part lit up that somebody is on, by its name; null for none. */
  figure?: ReactNode | ((lit: string | null) => ReactNode)
  parts?: HelpPart[]
  facts?: [name: string, value: string][]
}

interface Shared {
  help: SectionHelp
  handle: Popover.Handle<string | null>
  /** Which part somebody is on, or null when on none. */
  point: (part: string | null) => void
}

const HelpContext = createContext<Shared | null>(null)

/**
 * The help of one section, in one card beside the panel: from the i of the section, or from that of a field, which
 * lights up that part. While it is open, the field that somebody points at or types in lights up too. Pinned, it stays
 * open while the settings change.
 */
export function ContextHelp({
  help,
  side = "left",
  children,
}: {
  help: SectionHelp
  /** Where the card comes: left of the side panel, or under a bar over the graph. */
  side?: "left" | "bottom"
  children: ReactNode
}) {
  const [handle] = useState(() => Popover.createHandle<string | null>())
  const [pointed, setPointed] = useState<string | null>(null)
  const [isPinned, setIsPinned] = useState(false)
  const trigger = useRef<Element | null>(null)
  const shared = useMemo(
    () => ({ help, handle, point: setPointed }),
    [help, handle]
  )
  const anchor = {
    // At the edge of the side panel, so that it never covers the settings.
    getBoundingClientRect() {
      const own = trigger.current?.getBoundingClientRect() ?? new DOMRect()
      const panel = trigger.current?.closest("aside")?.getBoundingClientRect()
      return panel ? new DOMRect(panel.left, own.top, 0, own.height) : own
    },
  }
  return (
    <HelpContext value={shared}>
      {children}
      <Popover.Root
        handle={handle}
        onOpenChange={(isOpen, details) => {
          const isAsked =
            details.reason === "close-press" || details.reason === "escape-key"
          if (!isOpen && isPinned && !isAsked) {
            details.cancel()
            return
          }
          if (isOpen) {
            trigger.current = details.trigger ?? trigger.current
          } else {
            setIsPinned(false)
          }
        }}
      >
        {({ payload }) => (
          <PopoverContent
            side={side}
            align={side === "left" ? "start" : "end"}
            sideOffset={side === "left" ? 10 : 4}
            anchor={anchor}
            className="max-h-[80vh] w-80 gap-0 overflow-y-auto p-0"
          >
            <Card
              help={help}
              lit={pointed ?? payload ?? null}
              isPinned={isPinned}
              onPin={() => setIsPinned((was) => !was)}
            />
          </PopoverContent>
        )}
      </Popover.Root>
    </HelpContext>
  )
}

function Card({
  help: { title, text, figure, parts = [], facts = [] },
  lit,
  isPinned,
  onPin,
}: {
  help: SectionHelp
  lit: string | null
  isPinned: boolean
  onPin: () => void
}) {
  const litPart = parts.find(({ name }) => name === lit)
  const shown =
    litPart?.figure ?? (typeof figure === "function" ? figure(lit) : figure)
  return (
    <>
      <div className="flex items-center gap-1 py-1.5 pr-1.5 pl-3">
        <PopoverTitle className="flex-1">{title}</PopoverTitle>
        <IconButton
          label="Keep open"
          size="icon-xs"
          aria-pressed={isPinned}
          className={cn("text-muted-foreground", isPinned && "text-primary")}
          onClick={onPin}
        >
          <Pin />
        </IconButton>
        <Popover.Close
          aria-label="Close"
          className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <X className="size-3.5" />
        </Popover.Close>
      </div>
      {shown && <div className="border-y bg-muted/40 p-3">{shown}</div>}
      <div className="space-y-2 p-3">
        <p className="text-muted-foreground">{text}</p>
        {parts.length > 0 && (
          <dl className="space-y-0.5">
            {parts.map((part) => (
              <Part key={part.name} part={part} isLit={part.name === lit} />
            ))}
          </dl>
        )}
        <Facts facts={facts} />
      </div>
    </>
  )
}

function Part({ part, isLit }: { part: HelpPart; isLit: boolean }) {
  const place = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (isLit) {
      place.current?.scrollIntoView?.({ block: "nearest" })
    }
  }, [isLit])
  return (
    <div
      ref={place}
      aria-current={isLit || undefined}
      className={cn(
        "-mx-1.5 rounded-md px-1.5 py-1",
        isLit && "bg-primary/10 ring-1 ring-primary/30"
      )}
    >
      <dt className="font-medium">{part.name}</dt>
      <dd className="text-muted-foreground">{part.text}</dd>
      {part.facts && <Facts facts={part.facts} />}
    </div>
  )
}

function Facts({ facts }: { facts: [string, string][] }) {
  if (facts.length === 0) {
    return null
  }
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
      {facts.map(([name, value]) => (
        <div key={name} className="flex gap-1.5">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The i that opens the help of the section; with a part, with that part lit. */
export function HelpButton({ part = null }: { part?: string | null }) {
  const shared = use(HelpContext)
  if (!shared) {
    return null
  }
  return (
    <Popover.Trigger
      handle={shared.handle}
      payload={part}
      openOnHover
      delay={250}
      aria-label={`Help: ${part ?? shared.help.title}`}
      className={cn(
        "inline-grid size-5 shrink-0 cursor-help place-items-center rounded-full outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:text-primary",
        // At a field it is there to find, not to look at.
        part ? "text-muted-foreground/35" : "text-muted-foreground/60"
      )}
    >
      <Info className="size-3.5" />
    </Popover.Trigger>
  )
}

/**
 * For a field: whether the help of its section has a part with its name, and what lights that part up when somebody
 * points at it or types in it.
 */
export function useHelpPart(name: string) {
  const shared = use(HelpContext)
  const has = shared?.help.parts?.some((part) => part.name === name) ?? false
  if (!shared || !has) {
    return null
  }
  const on = () => shared.point(name)
  const off = () => shared.point(null)
  return {
    onPointerEnter: on,
    onPointerLeave: off,
    onFocus: on,
    onBlur: off,
  }
}
