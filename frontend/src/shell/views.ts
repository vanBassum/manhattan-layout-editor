import { Activity, Grid2x2, type LucideIcon } from "lucide-react"
import { useMatch } from "react-router"

import { SchematicIcon } from "@/shell/SchematicIcon"

/** The ways to look at a project, in the order of the bar. Each has a page at /projects/:projectId/:path. */
export const views: {
  path: string
  name: string
  icon: LucideIcon | typeof SchematicIcon
}[] = [
  { path: "schematic", name: "Schematic", icon: SchematicIcon },
  { path: "board", name: "PCB", icon: Grid2x2 },
  { path: "simulation", name: "Simulation", icon: Activity },
]

/** The project on the screen and how it is looked at; null on a page that is not about a project. */
export function useCurrentView() {
  const match = useMatch("/projects/:projectId/:view")
  return (
    match && { projectId: match.params.projectId!, view: match.params.view! }
  )
}
