import type { ReactNode } from "react"
import { Link } from "react-router"

import { ApiError } from "@/api/client"
import { ErrorBar } from "@/viewer/ErrorBar"
import { OldVersionBar } from "@/viewer/OldVersionBar"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  left?: ReactNode
  right: ReactNode
  /** What it is all about. */
  children: ReactNode
}

/** The page of a project: the middle, with a panel on one or both sides. */
export function ProjectLayout({ project, left, right, children }: Props) {
  const { history, historyError } = project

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
      {children}
      {/* Columns on both sides of the middle; on a phone together in one that scrolls, under it. */}
      <div className="flex h-2/5 shrink-0 flex-col gap-2 overflow-y-auto md:contents">
        {right}
        {left}
      </div>
    </div>
  )
}

/** What there is to say about the version that is on the screen. */
export function VersionMessages({
  project: { history, version, isCurrent, show, restoring, restore },
}: {
  project: Project
}) {
  return (
    <>
      {history && !isCurrent && version !== undefined && (
        <OldVersionBar
          version={version}
          isPending={restoring.isPending}
          onLeave={() => show(history.version)}
          onRestore={() => restore(version)}
        />
      )}
      {restoring.error && (
        <ErrorBar message={restoring.error.message} onClose={restoring.reset} />
      )}
    </>
  )
}
