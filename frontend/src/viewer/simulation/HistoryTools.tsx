import { Redo2, Undo2 } from "lucide-react"

import { ToolButton } from "@/components/ToolButton"
import type { Project } from "@/viewer/useProject"

/** Undo and redo in the toolbar of a graph. */
export function HistoryTools({ undo, redo }: Pick<Project, "undo" | "redo">) {
  return (
    <>
      <ToolButton
        name="Undo"
        title={undo.summary && `Undo: ${undo.summary}`}
        disabled={!undo.take}
        onClick={undo.take}
      >
        <Undo2 />
      </ToolButton>
      <ToolButton
        name="Redo"
        title={redo.summary && `Redo: ${redo.summary}`}
        disabled={!redo.take}
        onClick={redo.take}
      >
        <Redo2 />
      </ToolButton>
    </>
  )
}
