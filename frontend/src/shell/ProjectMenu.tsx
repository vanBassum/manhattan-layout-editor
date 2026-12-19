import { ChevronDown } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { UnsavedDot } from "@/drafts/UnsavedDot"
import { useChanges } from "@/drafts/useDraft"
import { ProjectsDialog } from "@/projects/ProjectsDialog"
import { useProjects } from "@/projects/useProjects"

/**
 * The name of the project in this browser tab, on the left of the top bar and always in view. It opens all projects,
 * to open another one, copy this one or begin a new one.
 */
export function ProjectMenu({ projectId }: { projectId: string | null }) {
  const { data: projects } = useProjects()
  const [isOpen, setIsOpen] = useState(false)
  const name = projects?.find(({ id }) => id === projectId)?.name

  return (
    <>
      <Button
        variant="ghost"
        aria-label={name ? `Project ${name}` : "Projects"}
        onClick={() => setIsOpen(true)}
        className="h-8 max-w-60 min-w-0 shrink-0 gap-1.5 px-2 text-sm font-semibold"
      >
        <span className="truncate">{name ?? "Projects"}</span>
        {projectId && <Unsaved projectId={projectId} />}
        <ChevronDown className="text-muted-foreground" />
      </Button>
      {isOpen && <ProjectsDialog onClose={() => setIsOpen(false)} />}
    </>
  )
}

function Unsaved({ projectId }: { projectId: string }) {
  const draft = useChanges(projectId)
  return draft && draft.changes.length > 0 && <UnsavedDot />
}
