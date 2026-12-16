import { useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import { ApiError } from "@/api/client"
import { DesignCanvas } from "@/viewer/canvas/DesignCanvas"
import type { Side } from "@/viewer/design"
import { ErrorBar } from "@/viewer/ErrorBar"
import { OldVersionBar } from "@/viewer/OldVersionBar"
import { DetailsPanel } from "@/viewer/panel/DetailsPanel"
import { HistoryList } from "@/viewer/panel/HistoryList"
import { countProblems, ProblemList } from "@/viewer/panel/ProblemList"
import { SidePanel, type PanelTab } from "@/viewer/panel/SidePanel"
import { ProjectHeader } from "@/viewer/ProjectHeader"
import { findSelected, type Selection } from "@/viewer/selection"
import { useDesign, useHistory } from "@/viewer/useDesign"
import { useDesignChange } from "@/viewer/useDesignChange"
import { useShortcuts } from "@/viewer/useShortcuts"

/** One project: its drawing with everything around it. The address says which side and which version. */
export function ProjectPage({ side }: { side: Side }) {
  const projectId = useParams().projectId!
  const [search, setSearch] = useSearchParams()
  const [selection, setSelection] = useState<Selection | null>(null)
  const [tab, setTab] = useState<PanelTab>("details")

  const { data: history, error: historyError } = useHistory(projectId)
  const asked = Number(search.get("version")) || history?.version
  const { data: design, error: designError } = useDesign(projectId, side, asked)
  const change = useDesignChange(projectId)

  const isCurrent = asked === history?.version
  const selected = design ? findSelected(design, selection) : null

  function select(next: Selection | null) {
    setSelection(next)
    if (next) {
      setTab("details")
    }
  }
  function show(version: number) {
    setSearch(version === history?.version ? {} : { version: `${version}` })
  }

  function setValue(reference: string, value: string) {
    // Based on the version that is on the screen: that is the one the user looked at.
    const version = design!.status.version
    change.mutate({ kind: "setValue", version, reference, value })
  }

  const canStep = history && isCurrent && !change.isPending
  const undo =
    canStep && history.undoTo !== null
      ? () => change.mutate({ kind: "undo", version: history.version })
      : undefined
  const redo =
    canStep && history.redoTo !== null
      ? () => change.mutate({ kind: "redo", version: history.version })
      : undefined
  useShortcuts({ undo, redo, escape: () => setSelection(null) })

  // A backend that is away for a moment is no reason to take away what is on the screen.
  const isGone = historyError instanceof ApiError && historyError.isRefusal
  if (historyError && (isGone || !history)) {
    return (
      <main className="space-y-2 p-6 text-sm">
        <p role="alert" className="text-destructive">
          {historyError.message}
        </p>
        <Link to="/" className="underline">
          All projects
        </Link>
      </main>
    )
  }

  return (
    <div className="flex h-dvh flex-col">
      <title>{history?.project}</title>
      <ProjectHeader side={side} history={history} undo={undo} redo={redo} />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-0 flex-1">
          <DesignCanvas
            side={side}
            design={design}
            selected={selected}
            onSelect={select}
          />
          {/* On top of the drawing, so that it stays where it is. */}
          <div className="absolute inset-x-0 top-0 bg-background">
            {history && !isCurrent && asked !== undefined && (
              <OldVersionBar
                version={asked}
                isPending={change.isPending}
                onLeave={() => show(history.version)}
                onRestore={() =>
                  change.mutate(
                    {
                      kind: "restore",
                      number: asked,
                      version: history.version,
                    },
                    { onSuccess: () => setSearch({}) }
                  )
                }
              />
            )}
            {designError && <ErrorBar message={designError.message} />}
            {change.error && (
              <ErrorBar message={change.error.message} onClose={change.reset} />
            )}
          </div>
        </main>
        <SidePanel
          tab={tab}
          onTab={setTab}
          problemCount={design ? countProblems(design.status) : 0}
          details={
            design && (
              <DetailsPanel
                design={design}
                selected={selected}
                onSelect={select}
                onSetValue={isCurrent && !change.isPending ? setValue : null}
              />
            )
          }
          problems={design && <ProblemList status={design.status} />}
          history={
            history && (
              <HistoryList history={history} shown={asked} onShow={show} />
            )
          }
        />
      </div>
    </div>
  )
}
