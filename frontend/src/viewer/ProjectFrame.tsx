import type { ReactNode } from "react"
import { Link } from "react-router"

import { ApiError } from "@/api/client"
import type { Design, DrawingName, Trace } from "@/viewer/design"
import { DrawingArea } from "@/viewer/DrawingArea"
import { ErrorBar } from "@/viewer/ErrorBar"
import { OldVersionBar } from "@/viewer/OldVersionBar"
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
  const { history, historyError, version, isCurrent, restoring } = project

  // A backend that is away for a moment is no reason to take away what is on the screen.
  const isGone = historyError instanceof ApiError && historyError.isRefusal
  if (historyError && (isGone || !history)) {
    return (
      <main className="space-y-2 p-6 text-sm">
        <p role="alert" className="text-destructive">
          {historyError.message}
        </p>
        <Link to="/" className="underline">
          Back to the editor
        </Link>
      </main>
    )
  }

  return (
    <div className="flex h-full flex-col gap-2 p-2 md:flex-row">
      <title>{history?.project}</title>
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
        {history && !isCurrent && version !== undefined && (
          <OldVersionBar
            version={version}
            isPending={restoring.isPending}
            onLeave={() => project.show(history.version)}
            onRestore={() => project.restore(version)}
          />
        )}
        {messages}
        {designError && <ErrorBar message={designError.message} />}
        {restoring.error && (
          <ErrorBar
            message={restoring.error.message}
            onClose={restoring.reset}
          />
        )}
      </DrawingArea>
      {/* Columns on both sides of the drawing; on a phone together in one that scrolls, under it. */}
      <div className="flex h-2/5 shrink-0 flex-col gap-2 overflow-y-auto md:contents">
        {right}
        {left}
      </div>
    </div>
  )
}
