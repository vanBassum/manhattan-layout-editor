import { ChevronDown, CircuitBoard, X } from "lucide-react"
import { cn } from "cn"
import { useEffect, useRef } from "react"
import { Link, useNavigate } from "react-router"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useElementSize } from "@/components/useElementSize"
import { useProjects } from "@/projects/useProjects"
import { divideTabs, neighbourOf, useOpenProjects } from "@/shell/openProjects"
import { useCurrentView, views } from "@/shell/views"

/** As wide as a tab gets, in pixels: with room for all of them, a short name is never cut off. */
const tabWidth = 170

/** A tab for every open project. Closing one leaves the project as it is. */
export function ProjectTabs() {
  const list = useRef<HTMLElement>(null)
  const size = useElementSize(list)
  const navigate = useNavigate()
  const { data: projects } = useProjects()
  const { ids, open, close } = useOpenProjects()
  const current = useCurrentView()
  const activeId = current?.projectId

  useEffect(() => {
    if (activeId) {
      open(activeId)
    }
  }, [activeId, open])

  // Another project opens in the view this one is in.
  const view = current?.view ?? views[0].path
  const addressOf = (id: string) => `/projects/${id}/${view}`

  // A project that is not there any more has no tab either.
  const tabs = ids.flatMap(
    (id) => projects?.find((project) => project.id === id) ?? []
  )
  const room = size ? Math.max(1, Math.floor(size.width / tabWidth)) : 1
  const [shown, rest] = divideTabs(tabs, activeId, room)

  function closeTab(id: string) {
    if (id === activeId) {
      const next = neighbourOf(
        tabs.map((tab) => tab.id),
        id
      )
      void navigate(next ? addressOf(next) : "/")
    }
    close(id)
  }

  return (
    <nav
      ref={list}
      aria-label="Open projects"
      className="flex min-w-0 flex-1 items-end gap-1 self-stretch pt-[7px]"
    >
      {shown.map(({ id, name }) => (
        <div
          key={id}
          className={cn(
            "flex h-[29px] max-w-[170px] min-w-0 items-center rounded-t-md border border-b-2 bg-muted pr-1 text-[13px] text-muted-foreground",
            id === activeId && "border-b-primary bg-card text-foreground"
          )}
        >
          <Link
            to={addressOf(id)}
            aria-current={id === activeId ? "page" : undefined}
            className="flex h-full min-w-0 items-center gap-2 rounded-md pr-1 pl-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <CircuitBoard className="size-3.5 shrink-0" />
            <span className="truncate">{name}</span>
          </Link>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Close ${name}`}
            onClick={() => closeTab(id)}
          >
            <X />
          </Button>
        </div>
      ))}
      {rest.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" className="mb-px px-2" />}
            aria-label={`${rest.length} more open projects`}
          >
            +{rest.length}
            <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {rest.map(({ id, name }) => (
              <DropdownMenuItem key={id} render={<Link to={addressOf(id)} />}>
                <span className="truncate">{name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </nav>
  )
}
