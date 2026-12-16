import { Unplug } from "lucide-react"

import { useConnected } from "@/api/LiveUpdates"
import { IconButton } from "@/components/IconButton"
import { SaveButton } from "@/drafts/SaveButton"
import { useOpenProjects } from "@/shell/openProjects"
import { ProjectTabs } from "@/shell/ProjectTabs"

export function Header() {
  const connected = useConnected()
  const { active } = useOpenProjects()
  return (
    <header className="flex h-[43px] shrink-0 items-center gap-2 border-b bg-card px-2">
      <ProjectTabs />
      {active && (
        <SaveButton key={active.projectId} projectId={active.projectId} />
      )}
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
