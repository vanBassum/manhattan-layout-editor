import { Menu } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router"

import { useMe, useSignOut } from "@/access/useAccess"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DuplicateProjectDialog } from "@/projects/DuplicateProjectDialog"
import { NewProjectDialog } from "@/projects/NewProjectDialog"
import { useProjects } from "@/projects/useProjects"
import { ShortcutsDialog } from "@/shell/ShortcutsDialog"
import { useCurrentView } from "@/shell/views"

export function AppMenu() {
  const [dialog, setDialog] = useState<"new" | "duplicate" | "shortcuts">()
  const close = () => setDialog(undefined)
  const navigate = useNavigate()
  const { data: me } = useMe()
  const signOut = useSignOut()
  const { data: projects } = useProjects()
  const current = useCurrentView()
  const project = projects?.find(({ id }) => id === current?.projectId)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="outline" className="h-[30px] gap-2 px-3" />}
        >
          <Menu />
          <span className="max-md:sr-only">Menu</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuItem onClick={() => setDialog("new")}>
            New project…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void navigate("/")}>
            Open project
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!project}
            onClick={() => setDialog("duplicate")}
          >
            Duplicate project…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link to="/assistants" />}>
            AI assistants
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog("shortcuts")}>
            Keyboard and mouse
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
            <span className="ml-auto min-w-0 truncate text-muted-foreground">
              {me?.email}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {signOut.error && (
        <p role="alert" className="text-xs text-destructive">
          {signOut.error.message}
        </p>
      )}
      {dialog === "new" && <NewProjectDialog onClose={close} />}
      {dialog === "duplicate" && project && (
        <DuplicateProjectDialog project={project} onClose={close} />
      )}
      {dialog === "shortcuts" && <ShortcutsDialog onClose={close} />}
    </>
  )
}
