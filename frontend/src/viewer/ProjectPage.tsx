import { Link, useParams, useSearchParams } from "react-router"

import { ApiError } from "@/api/client"
import { useStored } from "@/settings/useStored"
import type { Side } from "@/viewer/design"
import { DrawingArea } from "@/viewer/DrawingArea"
import { ErrorBar } from "@/viewer/ErrorBar"
import { OldVersionBar } from "@/viewer/OldVersionBar"
import { BoardSection } from "@/viewer/panel/BoardSection"
import { CheckSection } from "@/viewer/panel/CheckSection"
import { HistorySection } from "@/viewer/panel/HistorySection"
import { NetsSection } from "@/viewer/panel/NetsSection"
import { PartsPanel } from "@/viewer/panel/PartsPanel"
import { SelectionSection } from "@/viewer/panel/SelectionSection"
import { SidePanel } from "@/viewer/panel/SidePanel"
import { findSelected, type Selection } from "@/viewer/selection"
import type { Step } from "@/viewer/Toolbar"
import { useDesign, useHistory } from "@/viewer/useDesign"
import { useDesignChange } from "@/viewer/useDesignChange"

/** One project: its drawing with everything around it. The address says which side and which version. */
export function ProjectPage({ side }: { side: Side }) {
  const projectId = useParams().projectId!
  const [search, setSearch] = useSearchParams()
  // Both sides show the same parts and nets, so they share it.
  const [selection, changeSelection] = useStored<Selection | null>(
    `selection.${projectId}`,
    null
  )
  const select = (next: Selection | null) => changeSelection(() => next)

  const { data: history, error: historyError } = useHistory(projectId)
  const asked = Number(search.get("version")) || history?.version
  const { data: design, error: designError } = useDesign(projectId, side, asked)
  const change = useDesignChange(projectId)

  const isCurrent = asked === history?.version
  const selected = design ? findSelected(design, selection) : null

  function show(version: number) {
    setSearch(version === history?.version ? {} : { version: `${version}` })
  }

  function setValue(reference: string, value: string) {
    // Based on the version that is on the screen: that is the one the user looked at.
    const version = design!.status.version
    change.mutate({ kind: "setValue", version, reference, value })
  }

  const canStep = history && isCurrent && !change.isPending
  const stepOf = (
    kind: "undo" | "redo",
    to: number | null | undefined,
    about: number | null | undefined
  ): Step => ({
    summary: history?.versions.find(({ number }) => number === about)?.summary,
    take:
      canStep && to !== null
        ? () => change.mutate({ kind, version: history.version })
        : undefined,
  })
  const undo = stepOf("undo", history?.undoTo, history?.version)
  const redo = stepOf("redo", history?.redoTo, history?.redoTo)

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
        projectId={projectId}
        side={side}
        design={design}
        selected={selected}
        onSelect={select}
        undo={undo}
        redo={redo}
      >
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
      </DrawingArea>
      {/* Columns on both sides of the drawing; on a phone together in one that scrolls, under it. */}
      <div className="flex h-2/5 shrink-0 flex-col gap-2 overflow-y-auto md:contents">
        <SidePanel
          side="right"
          title={side === "schematic" ? "Schematic" : "PCB"}
          initialWidth={320}
        >
          {design && (
            <>
              <SelectionSection
                side={side}
                design={design}
                selected={selected}
                onSelect={select}
                onSetValue={isCurrent && !change.isPending ? setValue : null}
              />
              <NetsSection
                nets={design.nets}
                selected={selected}
                onSelect={select}
              />
              {design.board && <BoardSection {...design.board} />}
              <CheckSection side={side} status={design.status} />
            </>
          )}
          {history && (
            <HistorySection history={history} shown={asked} onShow={show} />
          )}
        </SidePanel>
        <PartsPanel design={design} selected={selected} onSelect={select} />
      </div>
    </div>
  )
}
