import type { ReactNode } from "react"

import type { Design, DrawingName, Trace } from "@/viewer/design"
import { DrawingArea } from "@/viewer/DrawingArea"
import { ErrorBar } from "@/viewer/ErrorBar"
import { ProjectLayout, VersionMessages } from "@/viewer/ProjectLayout"
import type { Selected } from "@/viewer/selection"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  name: DrawingName
  design: Design | undefined
  designError: Error | null
  selected: Selected | null
  /** What to say about a part that is pointed at. */
  aboutPart?: (reference: string) => ReactNode
  /** The stretches of wire that can be pointed at, and what to say about one. */
  traces?: Trace[]
  aboutTrace?: (trace: Trace) => ReactNode
  /** More messages about the drawing. */
  messages?: ReactNode
  left?: ReactNode
  right: ReactNode
}

/** A drawing of a project with a panel on each side, the same for every way to look at it. */
export function ProjectFrame({
  project,
  name,
  design,
  designError,
  selected,
  aboutPart,
  traces,
  aboutTrace,
  messages,
  left,
  right,
}: Props) {
  return (
    <ProjectLayout project={project} left={left} right={right}>
      <DrawingArea
        projectId={project.id}
        name={name}
        design={design}
        selected={selected}
        onSelect={project.select}
        undo={project.undo}
        redo={project.redo}
        aboutPart={aboutPart}
        traces={traces}
        aboutTrace={aboutTrace}
      >
        <VersionMessages project={project} />
        {messages}
        {designError && <ErrorBar message={designError.message} />}
      </DrawingArea>
    </ProjectLayout>
  )
}
