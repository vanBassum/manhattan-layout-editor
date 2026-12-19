import { Unplug } from "lucide-react"
import { useEffect } from "react"

import { useConnected } from "@/api/LiveUpdates"
import { IconButton } from "@/components/IconButton"
import { SaveButton } from "@/drafts/SaveButton"
import { BenchTabs } from "@/shell/BenchTabs"
import { useLastVisit } from "@/shell/lastVisit"
import { ProjectMenu } from "@/shell/ProjectMenu"
import { useCurrentView } from "@/shell/views"

/**
 * The bar on top, for the project in this browser tab: its name on the left, always in view; the tabs of its benches
 * in the middle; on the right what the page does, and Save.
 */
export function Header({
  actionRef,
}: {
  /** Where a page can put what it does. */
  actionRef: (place: HTMLElement | null) => void
}) {
  const connected = useConnected()
  const { projectId: shownId, view: shownView } = useCurrentView() ?? {}
  const { active, visit } = useLastVisit()
  const projectId = active?.projectId ?? null

  useEffect(() => {
    if (shownId && shownView) {
      visit(shownId, shownView)
    }
  }, [shownId, shownView, visit])

  return (
    <header className="flex h-11 min-w-0 flex-1 items-center gap-2 border-b bg-background pr-2 pl-1.5">
      <ProjectMenu projectId={projectId} />
      <div aria-hidden className="h-5 w-px shrink-0 bg-border" />
      <BenchTabs projectId={projectId} />
      <div ref={actionRef} className="flex shrink-0 empty:hidden" />
      {projectId && <SaveButton key={projectId} projectId={projectId} />}
      {!connected && (
        <IconButton
          label="Not connected"
          hint="No connection: changes do not come in"
          className="text-destructive"
        >
          <Unplug />
        </IconButton>
      )}
    </header>
  )
}
