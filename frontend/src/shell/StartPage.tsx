import { useState } from "react"
import { Navigate } from "react-router"

import { Button } from "@/components/ui/button"
import { ProjectsDialog } from "@/projects/ProjectsDialog"
import { useProjects } from "@/projects/useProjects"
import { useLastVisit } from "@/shell/lastVisit"

/** Goes on where this browser was. Without a project to go on with there is an empty page, and all projects to choose from. */
export function StartPage() {
  const { data: projects } = useProjects()
  const { active, lastAddress } = useLastVisit()
  const [isChoosing, setIsChoosing] = useState(true)

  // Until the projects are known there is no telling.
  if (!projects) {
    return null
  }
  // A project that is not there any more is not gone on with.
  if (lastAddress && projects.some(({ id }) => id === active?.projectId)) {
    return <Navigate to={lastAddress} replace />
  }
  return (
    <main className="h-full p-2">
      <title>Manhattan</title>
      <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border bg-muted text-ui text-muted-foreground">
        No project is open.
        <Button onClick={() => setIsChoosing(true)}>Open a project</Button>
      </div>
      {isChoosing && <ProjectsDialog onClose={() => setIsChoosing(false)} />}
    </main>
  )
}
