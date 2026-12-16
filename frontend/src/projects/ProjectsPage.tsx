import { CreateProjectForm } from "@/projects/CreateProjectForm"
import { ProjectList } from "@/projects/ProjectList"

export function ProjectsPage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <title>Projects</title>
      <h1 className="text-lg font-semibold">Projects</h1>
      <CreateProjectForm />
      <ProjectList />
    </main>
  )
}
