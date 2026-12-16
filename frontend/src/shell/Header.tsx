import { Unplug } from "lucide-react"

import { useConnected } from "@/api/LiveUpdates"
import { IconButton } from "@/components/IconButton"
import { AppMenu } from "@/shell/AppMenu"
import { ProjectTabs } from "@/shell/ProjectTabs"

export function Header() {
  const connected = useConnected()
  return (
    <header className="flex h-[43px] shrink-0 items-center gap-2 border-b bg-card px-2">
      <AppMenu />
      <ProjectTabs />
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
