import { cn } from "cn"
import { Check, Copy, FolderOpen, Plus, Search } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"

import type { Schemas } from "@/api/client"
import { IconButton } from "@/components/IconButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DuplicateProjectDialog } from "@/projects/DuplicateProjectDialog"
import { NewProjectDialog } from "@/projects/NewProjectDialog"
import { ProjectThumbnail } from "@/projects/ProjectThumbnail"
import { useProjects } from "@/projects/useProjects"
import { useCurrentView, views } from "@/shell/views"

type Project = Schemas["ProjectSummary"]

/** All projects with a picture of each, to open one, copy one or begin a new one. */
export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const { data: projects, error } = useProjects()
  const current = useCurrentView()
  const [search, setSearch] = useState("")
  const [naming, setNaming] = useState<"new" | Project | null>(null)

  if (naming) {
    const props = { onCancel: () => setNaming(null), onMade: onClose }
    return naming === "new" ? (
      <NewProjectDialog {...props} />
    ) : (
      <DuplicateProjectDialog project={naming} {...props} />
    )
  }

  const found = projects?.filter(({ name }) =>
    name.toLowerCase().includes(search.trim().toLowerCase())
  )
  const view = current?.view ?? views[0].path

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-4xl">
        <DialogHeader className="flex-row flex-wrap items-center gap-3 pr-8">
          <FolderOpen className="size-5 text-primary" />
          <DialogTitle className="text-base font-semibold">
            Projects
          </DialogTitle>
          <div className="relative ml-auto w-56 max-sm:order-last max-sm:w-full">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-7"
            />
          </div>
          <Button onClick={() => setNaming("new")} className="max-sm:ml-auto">
            <Plus />
            New project
          </Button>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-destructive">
            {error.message}
          </p>
        )}
        {found?.length === 0 && (
          <p className="text-[13px] text-muted-foreground">
            {search ? "Nothing found." : "No projects yet."}
          </p>
        )}
        <ul className="-m-1 grid min-h-0 grid-cols-1 gap-3 overflow-y-auto p-1 sm:grid-cols-2 lg:grid-cols-3">
          {found?.map((project) => (
            <li key={project.id}>
              <ProjectCard
                project={project}
                address={`/projects/${project.id}/${view}`}
                isCurrent={project.id === current?.projectId}
                onOpen={onClose}
                onDuplicate={() => setNaming(project)}
              />
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

const createdFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
})

function ProjectCard({
  project,
  address,
  isCurrent,
  onOpen,
  onDuplicate,
}: {
  project: Project
  address: string
  isCurrent: boolean
  onOpen: () => void
  onDuplicate: () => void
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border bg-card hover:border-primary/60",
        isCurrent && "border-primary ring-1 ring-primary"
      )}
    >
      <Link
        to={address}
        onClick={onOpen}
        aria-current={isCurrent ? "page" : undefined}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <div className="h-36 border-b bg-canvas p-2">
          <ProjectThumbnail project={project} />
        </div>
        <span className="block truncate px-3 pt-2 pr-10 text-[13px] font-semibold">
          {project.name}
        </span>
        <time
          dateTime={project.createdAt}
          className="block px-3 pb-2 text-[11px] text-muted-foreground"
        >
          {createdFormat.format(new Date(project.createdAt))}
        </time>
      </Link>
      {isCurrent && (
        <Check className="pointer-events-none absolute top-2 right-2 size-5 rounded-full bg-primary p-1 text-primary-foreground" />
      )}
      <IconButton
        label={`Duplicate ${project.name}`}
        hint="Duplicate"
        className="absolute right-2 bottom-2 text-muted-foreground"
        onClick={onDuplicate}
      >
        <Copy />
      </IconButton>
    </div>
  )
}
