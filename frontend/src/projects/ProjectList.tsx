import { Link } from "react-router"

import { useProjects } from "@/projects/useProjects"

const createdFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
})

export function ProjectList() {
  const { data: projects, error } = useProjects()

  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error.message}
      </p>
    )
  }
  if (!projects) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }
  if (projects.length === 0) {
    return <p className="text-sm text-muted-foreground">No projects yet.</p>
  }
  return (
    <ul className="divide-y rounded-lg border">
      {projects.map((project) => (
        <li key={project.id}>
          <Link
            to={`/projects/${project.id}/schematic`}
            className="flex items-baseline justify-between gap-4 px-3 py-2 outline-none hover:bg-muted focus-visible:bg-muted"
          >
            <span className="min-w-0 truncate text-sm font-medium">
              {project.name}
            </span>
            <time
              dateTime={project.createdAt}
              className="shrink-0 text-xs text-muted-foreground"
            >
              {createdFormat.format(new Date(project.createdAt))}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  )
}
