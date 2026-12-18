import type { Meta, StoryObj } from "@storybook/react-vite"
import {
  Crosshair,
  Download,
  Eye,
  Grid2x2,
  List,
  Maximize,
  Ruler,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { useState } from "react"

import { IconButton } from "@/components/IconButton"
import { Toolbar, ToolbarButton, ToolbarDivider } from "@/components/Toolbar"
import { Button } from "@/components/ui/button"
import { onCard } from "@/stories/frames"
import { HistoryTools } from "@/viewer/HistoryTools"

const meta: Meta = { title: "Layout/Toolbar and buttons" }
export default meta

type Story = StoryObj

function GraphBar() {
  const [hasCursors, setHasCursors] = useState(false)
  const [hasLegend, setHasLegend] = useState(true)
  const [hasGrid, setHasGrid] = useState(true)
  return (
    <Toolbar
      label="Graph"
      end={
        <>
          <ToolbarButton
            name="Grid"
            isPressed={hasGrid}
            onClick={() => setHasGrid(!hasGrid)}
          >
            <Grid2x2 />
          </ToolbarButton>
          <ToolbarButton name="View">
            <Eye />
          </ToolbarButton>
          <ToolbarButton name="Export" disabled>
            <Download />
          </ToolbarButton>
        </>
      }
    >
      <ToolbarButton name="Fit">
        <Maximize />
      </ToolbarButton>
      <ToolbarButton name="Zoom out">
        <ZoomOut />
      </ToolbarButton>
      <ToolbarButton name="Zoom in">
        <ZoomIn />
      </ToolbarButton>
      <ToolbarDivider />
      <HistoryTools
        undo={{ summary: "Set R2 to 4.7k", take: () => {} }}
        redo={{ summary: undefined, take: undefined }}
      />
      <ToolbarDivider />
      <ToolbarButton
        name="Cursors"
        isPressed={hasCursors}
        onClick={() => setHasCursors(!hasCursors)}
      >
        <Crosshair />
      </ToolbarButton>
      <ToolbarButton
        name="Legend"
        isPressed={hasLegend}
        onClick={() => setHasLegend(!hasLegend)}
      >
        <List />
      </ToolbarButton>
      <ToolbarButton name="Measurements">
        <Ruler />
      </ToolbarButton>
    </Toolbar>
  )
}

/**
 * Every toolbar has the same order: what comes first, Fit and zoom, Undo and Redo, its own buttons; at the right
 * Grid, View and Export. A button that is on looks pressed. Redo and Export are off here.
 */
export const GraphToolbar: Story = { render: () => <GraphBar /> }

/** Outside a toolbar: an icon alone, with what it does in its tooltip. */
export const IconButtons: Story = {
  decorators: [onCard],
  render: () => (
    <div className="flex items-center gap-1">
      <IconButton label="Hide CH1">
        <Eye />
      </IconButton>
      <IconButton label="Remove CH1" size="icon-sm">
        <Trash2 />
      </IconButton>
      <IconButton label="Remove CH2" size="icon-sm" disabled>
        <Trash2 />
      </IconButton>
    </div>
  ),
}

export const Buttons: Story = {
  decorators: [onCard],
  render: () => (
    <div className="flex items-center gap-2">
      <Button>Run</Button>
      <Button variant="outline">Cancel</Button>
      <Button variant="destructive">Remove</Button>
      <Button variant="ghost">Measure again</Button>
      <Button disabled>Set</Button>
    </div>
  ),
}
