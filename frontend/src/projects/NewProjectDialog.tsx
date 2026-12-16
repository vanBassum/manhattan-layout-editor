import { useNavigate } from "react-router"

import { ProjectNameDialog } from "@/projects/ProjectNameDialog"
import { useCreateProject } from "@/projects/useProjects"

export function NewProjectDialog({ onClose }: { onClose: () => void }) {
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
            onClose()
            void navigate(`/projects/${id}/schematic`)
          },
        })
      }
      onClose={onClose}
    />
  )
}
