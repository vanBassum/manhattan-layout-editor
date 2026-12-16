import { useState } from "react"

import { Page } from "@/components/Page"
import { Button } from "@/components/ui/button"
import { NewProjectDialog } from "@/projects/NewProjectDialog"
import { ProjectList } from "@/projects/ProjectList"

export function ProjectsPage() {
  const [isNaming, setIsNaming] = useState(false)
  return (
    <Page
      title="Projects"
      actions={<Button onClick={() => setIsNaming(true)}>New project</Button>}
    >
      <ProjectList />
      {isNaming && <NewProjectDialog onClose={() => setIsNaming(false)} />}
    </Page>
  )
}
