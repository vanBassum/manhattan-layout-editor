import { ChevronDown, CircuitBoard, X } from "lucide-react"
import { cn } from "cn"
import { useEffect, useRef } from "react"
import { Link, useLocation, useNavigate } from "react-router"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useElementSize } from "@/components/useElementSize"
import { UnsavedDot } from "@/drafts/UnsavedDot"
import { useChanges } from "@/drafts/useDraft"
import { divideTabs, neighbourOf, useOpenProjects } from "@/shell/openProjects"
import { useCurrentView, views } from "@/shell/views"

/** As wide as a tab gets, in pixels: with room for all of them, a short name is never cut off. */
const tabWidth = 200

/** A tab for every open project. Closing one leaves the project as it is. */
export function ProjectTabs() {
  const list = useRef<HTMLElement>(null)
  const size = useElementSize(list)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { tabs = [], active, visit, close } = useOpenProjects()
  const current = useCurrentView()
  const { projectId: shownId, view: shownView } = current ?? {}
  const activeId = active?.projectId
  // Another project opens in the view this one is in.
  const view = active?.view ?? views[0].path
  const addressOf = (id: string) => `/projects/${id}/${view}`

  useEffect(() => {
    if (shownId && shownView) {
      visit(shownId, shownView)
    }
  }, [shownId, shownView, visit])

  const room = size ? Math.max(1, Math.floor(size.width / tabWidth)) : 1
  const [shown, rest] = divideTabs(tabs, activeId, room)

  function closeTab(id: string) {
    if (id === activeId && !current) {
      // This page stays, but does not lead back to the closed project any more.
      void navigate(pathname, { replace: true, state: null })
    } else if (id === activeId) {
      const next = neighbourOf(tabs, id)
      void navigate(next ? addressOf(next.id) : "/")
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
            "flex h-[29px] max-w-[200px] min-w-0 items-center rounded-t-md border border-b-2 bg-muted pr-1 text-[13px] text-muted-foreground",
            id === activeId && "border-b-primary bg-card text-foreground"
          )}
        >
          <Link
            to={addressOf(id)}
            aria-current={id === activeId && (current ? "page" : "true")}
            className="flex h-full min-w-0 items-center gap-2 rounded-md pr-1 pl-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <CircuitBoard className="size-3.5 shrink-0" />
            <span className="truncate">{name}</span>
            <Unsaved projectId={id} />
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
                <Unsaved projectId={id} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </nav>
  )
}

function Unsaved({ projectId }: { projectId: string }) {
  const draft = useChanges(projectId)
  return draft && draft.changes.length > 0 && <UnsavedDot />
}
