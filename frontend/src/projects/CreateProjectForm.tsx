import { useState, type SubmitEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useCreateProject } from "@/projects/useProjects"

export function CreateProjectForm() {
  const [name, setName] = useState("")
  const createProject = useCreateProject()

  function submit(event: SubmitEvent) {
    event.preventDefault()
    createProject.mutate(name, { onSuccess: () => setName("") })
  }

  return (
    <form onSubmit={submit} className="space-y-1">
      <div className="flex gap-2">
        <Input
          aria-label="Name of the new project"
          placeholder="New project"
          value={name}
          aria-invalid={createProject.isError}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" disabled={createProject.isPending}>
          Create
        </Button>
      </div>
      {createProject.error && (
        <p role="alert" className="text-xs text-destructive">
          {createProject.error.message}
        </p>
      )}
    </form>
  )
}
