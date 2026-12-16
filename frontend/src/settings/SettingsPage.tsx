import { cn } from "cn"
import { Bot, Keyboard, Monitor, X } from "lucide-react"
import { useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router"

import { AssistantsSettings } from "@/access/AssistantsSettings"
import { IconButton } from "@/components/IconButton"
import { AppearanceSettings } from "@/settings/AppearanceSettings"
import { ShortcutsSettings } from "@/settings/ShortcutsSettings"

const sections = [
  {
    id: "appearance",
    title: "Appearance",
    icon: Monitor,
    Content: AppearanceSettings,
  },
  {
    id: "assistants",
    title: "AI assistants",
    icon: Bot,
    Content: AssistantsSettings,
  },
  {
    id: "shortcuts",
    title: "Keyboard and mouse",
    icon: Keyboard,
    Content: ShortcutsSettings,
  },
]

/** A section is the current one once its heading is this close to the top, in pixels. */
const closeToTop = 96

/** What the link to this page says about where somebody came from. */
export interface SettingsState {
  from: string
}

/** All settings on one page that scrolls. The menu shows where you are, and jumps. */
export function SettingsPage() {
  const navigate = useNavigate()
  const state = useLocation().state as SettingsState | null
  const scroller = useRef<HTMLDivElement>(null)
  const headings = useRef(new Map<string, HTMLElement>())
  const [current, setCurrent] = useState(sections[0].id)

  function onScroll() {
    const { scrollTop, clientHeight, scrollHeight } = scroller.current!
    const isAtEnd = scrollTop + clientHeight >= scrollHeight - 2
    const passed = sections.filter(
      ({ id }) =>
        isAtEnd || headings.current.get(id)!.offsetTop - scrollTop <= closeToTop
    )
    setCurrent((passed.at(-1) ?? sections[0]).id)
  }

  return (
    <div className="flex h-full gap-2 p-2">
      <title>Settings</title>
      <nav
        aria-label="Settings"
        className="flex w-56 shrink-0 flex-col gap-0.5 rounded-lg border bg-card p-1.5 max-md:hidden"
      >
        <h1 className="p-2 text-sm font-semibold">Settings</h1>
        {sections.map(({ id, title, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={id === current}
            onClick={() =>
              headings.current.get(id)!.scrollIntoView({ behavior: "smooth" })
            }
            className={cn(
              "flex items-center gap-2.5 rounded-md p-2 text-left text-[13px] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-4",
              id === current
                ? "bg-accent text-accent-foreground hover:bg-accent"
                : "[&_svg]:text-muted-foreground"
            )}
          >
            <Icon />
            {title}
          </button>
        ))}
      </nav>
      <main className="relative min-w-0 flex-1 overflow-hidden rounded-lg border bg-card">
        <IconButton
          label="Close settings"
          className="absolute top-2 right-2 z-10"
          onClick={() => void navigate(state?.from ?? "/")}
        >
          <X />
        </IconButton>
        <div
          ref={scroller}
          onScroll={onScroll}
          className="relative h-full overflow-y-auto"
        >
          <div className="max-w-3xl divide-y px-4 text-[13px] md:px-6">
            {sections.map(({ id, title, icon: Icon, Content }) => (
              <section
                key={id}
                ref={(element) => {
                  if (element) {
                    headings.current.set(id, element)
                  }
                }}
                className="space-y-5 py-6"
              >
                <h2 className="flex items-center gap-3 text-base font-semibold">
                  <Icon className="size-5 text-primary" />
                  {title}
                </h2>
                <Content />
              </section>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
