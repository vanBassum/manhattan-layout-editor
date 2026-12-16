import { FolderOpen } from "lucide-react"
import { useState } from "react"

import { IconButton } from "@/components/IconButton"
import { ProjectsDialog } from "@/projects/ProjectsDialog"

export function ProjectsButton() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <IconButton
        label="Projects"
        hintSide="right"
        className="size-9 text-muted-foreground [&_svg]:size-5!"
        onClick={() => setIsOpen(true)}
      >
        <FolderOpen />
      </IconButton>
      {isOpen && <ProjectsDialog onClose={() => setIsOpen(false)} />}
    </>
  )
}
