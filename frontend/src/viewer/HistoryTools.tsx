import { Redo2, Undo2 } from "lucide-react"

import { ToolbarButton } from "@/components/Toolbar"

/** A step through the history, and what it is about. */
export interface Step {
  summary: string | undefined
  /** Undefined when it is not possible now. */
  take: (() => void) | undefined
}

/** Undo and redo in a toolbar. */
export function HistoryTools({ undo, redo }: { undo: Step; redo: Step }) {
  return (
    <>
      <ToolbarButton
        name="Undo"
        title={undo.summary && `Undo: ${undo.summary}`}
        disabled={!undo.take}
        onClick={undo.take}
      >
        <Undo2 />
      </ToolbarButton>
      <ToolbarButton
        name="Redo"
        title={redo.summary && `Redo: ${redo.summary}`}
        disabled={!redo.take}
        onClick={redo.take}
      >
        <Redo2 />
      </ToolbarButton>
    </>
  )
}
