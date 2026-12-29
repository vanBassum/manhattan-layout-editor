import { Maximize, ZoomIn, ZoomOut } from "lucide-react"

import {
  Toolbar as Bar,
  ToolbarButton,
  ToolbarDivider,
} from "@/components/Toolbar"
import type { View } from "@/viewer/canvas/useView"
import type { DrawingName } from "@/viewer/design"
import { GridMenu } from "@/viewer/GridMenu"
import { HistoryTools, type Step } from "@/viewer/HistoryTools"
import { LayerMenu } from "@/viewer/LayerMenu"

interface Props {
  name: DrawingName
  view: View | null
  undo: Step
  redo: Step
}

export function Toolbar({ name, view, undo, redo }: Props) {
  return (
    <Bar
      label="View"
      end={
        <>
          <GridMenu name={name} />
          <LayerMenu name={name} />
        </>
      }
    >
      <ToolbarButton name="Fit" onClick={view?.fit}>
        <Maximize />
      </ToolbarButton>
      <ToolbarButton name="Zoom out" onClick={() => view?.zoom(1 / 1.4)}>
        <ZoomOut />
      </ToolbarButton>
      <ToolbarButton name="Zoom in" onClick={() => view?.zoom(1.4)}>
        <ZoomIn />
      </ToolbarButton>
      <ToolbarDivider />
      <HistoryTools undo={undo} redo={redo} />
    </Bar>
  )
}
