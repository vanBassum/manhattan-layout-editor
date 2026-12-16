import { Bot, LogOut } from "lucide-react"
import { Link } from "react-router"

import { useMe, useSignOut } from "@/access/useAccess"
import { IconButton } from "@/components/IconButton"
import { CreateProjectForm } from "@/projects/CreateProjectForm"
import { ProjectList } from "@/projects/ProjectList"

export function ProjectsPage() {
  const { data: me } = useMe()
  const signOut = useSignOut()

  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <title>Projects</title>
      <header className="flex items-center">
        <h1 className="flex-1 text-lg font-semibold">Projects</h1>
        <IconButton
          label="AI assistants"
          nativeButton={false}
          render={<Link to="/assistants" />}
        >
          <Bot />
        </IconButton>
        <IconButton
          label="Sign out"
          hint={`Sign out ${me?.email}`}
          onClick={() => signOut.mutate()}
          disabled={signOut.isPending}
        >
          <LogOut />
        </IconButton>
      </header>
      {signOut.error && (
        <p role="alert" className="text-sm text-destructive">
          {signOut.error.message}
        </p>
      )}
      <CreateProjectForm />
      <ProjectList />
    </main>
  )
}
