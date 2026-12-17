import { Maximize, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-react"
import type { ReactNode } from "react"

import type { View } from "@/viewer/canvas/useView"
import type { DrawingName } from "@/viewer/design"
import { GridMenu } from "@/viewer/GridMenu"
import { LayerMenu } from "@/viewer/LayerMenu"
import { ToolButton } from "@/components/ToolButton"

/** A step through the history, and what it is about. */
export interface Step {
  summary: string | undefined
  /** Undefined when it is not possible now. */
  take: (() => void) | undefined
}

interface Props {
  name: DrawingName
  view: View | null
  undo: Step
  redo: Step
  /** Before the others. */
  lead?: ReactNode
}

export function Toolbar({ name, view, undo, redo, lead }: Props) {
  return (
    <div
      role="toolbar"
      aria-label="View"
      className="no-scrollbar flex shrink-0 items-center overflow-x-auto rounded-lg border bg-card p-1.5 md:gap-0.5"
    >
      {lead && (
        <>
          {lead}
          <Divider />
        </>
      )}
      <ToolButton name="Fit" onClick={view?.fit}>
        <Maximize />
      </ToolButton>
      <ToolButton name="Zoom out" onClick={() => view?.zoom(1 / 1.4)}>
        <ZoomOut />
      </ToolButton>
      <ToolButton name="Zoom in" onClick={() => view?.zoom(1.4)}>
        <ZoomIn />
      </ToolButton>
      <Divider />
      <StepButton name="Undo" step={undo}>
        <Undo2 />
      </StepButton>
      <StepButton name="Redo" step={redo}>
        <Redo2 />
      </StepButton>
      <div className="ml-auto" />
      <Divider />
      <GridMenu name={name} />
      <LayerMenu name={name} />
    </div>
  )
}

function StepButton({
  name,
  step,
  children,
}: {
  name: string
  step: Step
  children: ReactNode
}) {
  return (
    <ToolButton
      name={name}
      title={step.summary && `${name}: ${step.summary}`}
      disabled={!step.take}
      onClick={step.take}
    >
      {children}
    </ToolButton>
  )
}

const Divider = () => <div className="mx-1 h-9 w-px bg-border" />
