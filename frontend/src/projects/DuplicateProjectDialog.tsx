import { useNavigate } from "react-router"

import type { Schemas } from "@/api/client"
import { ProjectNameDialog } from "@/projects/ProjectNameDialog"
import { useDuplicateProject } from "@/projects/useProjects"

interface Props {
  project: Schemas["ProjectSummary"]
  onCancel: () => void
  /** It is there, and comes in view. */
  onMade: () => void
}

export function DuplicateProjectDialog({ project, onCancel, onMade }: Props) {
  const navigate = useNavigate()
  const duplicate = useDuplicateProject(project.id)
  return (
    <ProjectNameDialog
      title={`Duplicate ${project.name}`}
      initialName={`${project.name} copy`}
      action="Duplicate"
      isPending={duplicate.isPending}
      error={duplicate.error}
      onSubmit={(name) =>
        duplicate.mutate(name, {
          onSuccess: ({ id }) => {
            onMade()
            void navigate(`/projects/${id}/schematic`)
          },
        })
      }
      onClose={onCancel}
    />
  )
}
