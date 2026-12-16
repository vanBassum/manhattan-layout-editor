import { useState } from "react"
import { Navigate } from "react-router"

import { Button } from "@/components/ui/button"
import { ProjectsDialog } from "@/projects/ProjectsDialog"
import { useOpenProjects } from "@/shell/openProjects"

/** Goes on where this browser was. Without an open project there is an empty editor, and all projects to choose from. */
export function StartPage() {
  const { tabs, lastAddress } = useOpenProjects()
  const [isChoosing, setIsChoosing] = useState(true)

  if (lastAddress) {
    return <Navigate to={lastAddress} replace />
  }
  // Until the projects are known there is no telling.
  if (!tabs) {
    return null
  }
  return (
    <main className="h-full p-2">
      <title>Manhattan</title>
      <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border bg-canvas text-[13px] text-muted-foreground">
        No project is open.
        <Button onClick={() => setIsChoosing(true)}>Open a project</Button>
      </div>
      {isChoosing && <ProjectsDialog onClose={() => setIsChoosing(false)} />}
    </main>
  )
}
