import { cn } from "cn"
import { Link } from "react-router"

import { useCurrentView } from "@/shell/views"

/**
 * A tab for every measurement setup of the project, in the top bar. A project has one setup for now, so there is one
 * tab: it leads to the bench.
 */
export function BenchTabs({ projectId }: { projectId: string | null }) {
  const isShown = useCurrentView()?.view === "bench"
  return (
    <nav
      aria-label="Benches"
      className="no-scrollbar flex min-w-0 flex-1 items-end gap-0.5 self-stretch overflow-x-auto"
    >
      {projectId && (
        <Link
          to={`/projects/${projectId}/bench`}
          aria-current={isShown ? "page" : undefined}
          className={cn(
            "relative flex h-9 shrink-0 items-center rounded-t-md px-3 text-sm text-muted-foreground outline-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
            isShown &&
              "font-medium text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-foreground"
          )}
        >
          Bench
        </Link>
      )}
    </nav>
  )
}
