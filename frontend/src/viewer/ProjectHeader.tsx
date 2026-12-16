import { ArrowLeft, Redo2, Undo2, Unplug } from "lucide-react"
import { Link } from "react-router"

import type { Schemas } from "@/api/client"
import { useConnected } from "@/api/LiveUpdates"
import { IconButton } from "@/components/IconButton"
import type { Side } from "@/viewer/design"
import { SideSwitch } from "@/viewer/SideSwitch"

interface Props {
  side: Side
  history: Schemas["ProjectHistory"] | undefined
  /** Undefined when there is nothing to undo. */
  undo: (() => void) | undefined
  redo: (() => void) | undefined
}

export function ProjectHeader({ side, history, undo, redo }: Props) {
  const connected = useConnected()
  const summaryOf = (number: number | null | undefined) =>
    history?.versions.find((version) => version.number === number)?.summary

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b px-2">
      <IconButton
        label="All projects"
        nativeButton={false}
        render={<Link to="/" />}
      >
        <ArrowLeft />
      </IconButton>
      <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">
        {history?.project}
      </h1>
      <SideSwitch side={side} />
      <div className="flex flex-1 justify-end">
        {!connected && (
          <IconButton
            label="Not connected"
            hint="No connection: changes do not come in"
            className="text-destructive"
          >
            <Unplug />
          </IconButton>
        )}
        <IconButton
          label="Undo"
          hint={`Undo: ${summaryOf(history?.version)}`}
          onClick={undo}
          disabled={!undo}
        >
          <Undo2 />
        </IconButton>
        <IconButton
          label="Redo"
          hint={`Redo: ${summaryOf(history?.redoTo)}`}
          onClick={redo}
          disabled={!redo}
        >
          <Redo2 />
        </IconButton>
      </div>
    </header>
  )
}
