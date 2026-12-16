import type { ReactNode } from "react"
import { Link } from "react-router"

import { ApiError } from "@/api/client"
import type { Design, DrawingName } from "@/viewer/design"
import { DrawingArea } from "@/viewer/DrawingArea"
import { ErrorBar } from "@/viewer/ErrorBar"
import { OldVersionBar } from "@/viewer/OldVersionBar"
import type { Selected } from "@/viewer/selection"
import type { Step } from "@/viewer/Toolbar"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  name: DrawingName
  design: Design | undefined
  designError: Error | null
  selected: Selected | null
  /** In place of the steps through the history. */
  undo?: Step
  redo?: Step
  /** More for the toolbar. */
  tools?: ReactNode
  /** More messages about the drawing. */
  messages?: ReactNode
  left: ReactNode
  right: ReactNode
}

/** A drawing of a project with a panel on each side, the same for every way to look at it. */
export function ProjectFrame({
  project,
  name,
  design,
  designError,
  selected,
  undo = project.undo,
  redo = project.redo,
  tools,
  messages,
  left,
  right,
}: Props) {
  const { history, historyError, version, isCurrent, change } = project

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
        undo={undo}
        redo={redo}
        tools={tools}
      >
        {history && !isCurrent && version !== undefined && (
          <OldVersionBar
            version={version}
            isPending={change.isPending}
            onLeave={() => project.show(history.version)}
            onRestore={() => project.restore(version)}
          />
        )}
        {messages}
        {designError && <ErrorBar message={designError.message} />}
        {change.error && (
          <ErrorBar message={change.error.message} onClose={change.reset} />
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
