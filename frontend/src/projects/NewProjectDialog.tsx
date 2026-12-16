import { useNavigate } from "react-router"

import { ProjectNameDialog } from "@/projects/ProjectNameDialog"
import { useCreateProject } from "@/projects/useProjects"

interface Props {
  onCancel: () => void
  /** It is there, and comes in view. */
  onMade: () => void
}

export function NewProjectDialog({ onCancel, onMade }: Props) {
  const navigate = useNavigate()
  const create = useCreateProject()
  return (
    <ProjectNameDialog
      title="New project"
      action="Create"
      isPending={create.isPending}
      error={create.error}
      onSubmit={(name) =>
        create.mutate(name, {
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
